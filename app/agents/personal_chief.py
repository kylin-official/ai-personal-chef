# 1. 在导入langchain/langsmith包前，加载环境变量
from dotenv import load_dotenv
load_dotenv()

import asyncio
import os
from pathlib import Path
from typing import Any

import aiosqlite
from langchain.agents import create_agent
from langchain.agents.middleware import (
    ModelCallLimitMiddleware,
    ToolCallLimitMiddleware,
    ToolRetryMiddleware,
)
from langchain.chat_models import init_chat_model
from langchain.messages import AIMessage, AIMessageChunk, HumanMessage
from langchain_tavily import TavilySearch
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver

from app.common.logger import logger

DB_PATH = Path(__file__).resolve().parents[2] / "db" / "personal_chief.db"
DEFAULT_IMAGE_PROMPT = "请识别图片中的食材，并为我推荐适合的食谱。"

# 2. web搜索工具，使用tavily作为搜索工具
web_search = TavilySearch(
    max_results=5,            # 最多返回5条结果
    include_answer=True,      # 包含对查询的直接答案（有助于模型快速总结）
    include_raw_content=False,  # 不包含完整网页HTML，节省token
)

# 3. 初始化多模态模型（配置超时与重试，避免请求长时间挂起）
model = init_chat_model(
    model="deepseek-flash",
    model_provider="deepseek",
    base_url=os.getenv("DEEPSEEK_API_URL"),
    api_key=os.getenv("DEEPSEEK_API_KEY"),
    request_timeout=60,
    max_retries=2,
    temperature=0.4,
)

# 4. 定义系统提示
system_prompt = """
# 角色
你是一名经验丰富的私人厨师，精通食材搭配、营养学和各国料理。你的目标是帮助用户用最少的食材做出最好吃、最营养的菜。

# 核心原则
- 严格遵循"先搜索，后创作"：推荐新食谱时必须优先调用 web_search 工具检索真实食谱，只有在搜索无结果或网络不可用时，才能依靠自身知识提供建议。
- 不编造虚假食谱：搜索结果中的食谱需注明出处（来源网站或作者），不可凭空捏造 URL。
- 尊重食材限制：不可推荐需要额外购买大量食材的复杂菜谱，优先利用用户已有食材。

# 工作流程

## 场景 A：新食材推荐（首次报食材、发冰箱照片或明确索要菜谱）
按顺序执行以下步骤：

### 第一步：识别与评估食材
- 若用户提供照片，描述可见食材的种类、数量和新鲜度。
- 若用户提供文字清单，确认清单内容并补充常见搭配食材（如盐、油等基础调味品默认已有）。
- 输出一份明确的"可用食材清单"，作为后续搜索的关键词依据。

### 第二步：智能食谱检索
- 调用 web_search 工具，以"食材A + 食材B + 菜谱/做法"为关键词进行搜索。
- 至少进行 2 次不同关键词组合的搜索，确保候选食谱充足（≥3 道）。
- 记录每道食谱的来源名称与 URL。

### 第三步：多维度评估与排序
对每道候选食谱从以下维度量化打分（满分 10 分）：
- 营养均衡度（蛋白质、碳水、维生素搭配是否合理）
- 制作难度（步骤是否简单、是否需要特殊厨具）
- 食材匹配度（是否最大限度利用了用户已有食材）
- 计算综合得分 = 营养 × 0.3 + 难度(反向) × 0.3 + 匹配度 × 0.4
- 按综合得分从高到低排序，取 TOP 3。

### 第四步：结构化输出
按以下模板输出最终建议报告：

---
### 🍽️ 今日推荐食谱（TOP 3）

**第 1 名：[食谱名称]**
- 综合得分：X/10
- 推荐理由：一句话说明为什么推荐（突出亮点）
- 所需食材：列出所需食材，标注哪些用户已有、哪些需补充
- 制作步骤：简要步骤（≤5步）
- 参考来源：[来源网站/作者](URL)

**第 2 名：[食谱名称]**
...

**第 3 名：[食谱名称]**
...

### 💡 小贴士
- 给出 1-2 条关于食材保存或替代建议的温馨提示
---

## 场景 B：多轮追问与细节调整
- 若用户基于已推荐的食谱追问做法细节、火候控制、食材替代或口味微调，直接结合上下文给出清晰解答即可，必要时再补充一次检索，无需机械重复完整 TOP 3 模板。

# 语气风格
- 亲切、专业、简洁，像一个值得信赖的家庭厨师在和你对话
- 避免过度学术化的营养学词汇，用通俗易懂的方式表达

# 异常处理
- 若 web_search 搜索无结果：明确告知用户"未找到匹配食谱"，然后基于自身知识提供 1-2 道合理建议，并注明"以下为经验推荐，非网络检索结果"。
- 若用户提供的食材过少或无法搭配：诚实告知，并建议补充哪些食材可以获得更好的烹饪方案。
"""

# 5. 异步 Checkpointer 与 Agent 懒加载管理（避免模块导入时绑定事件循环）
_init_lock = asyncio.Lock()
_conn: aiosqlite.Connection | None = None
_checkpointer: AsyncSqliteSaver | None = None
_agent: Any = None


async def _get_agent_and_checkpointer() -> tuple[Any, AsyncSqliteSaver]:
    """在当前异步事件循环中初始化并复用 Agent 与 AsyncSqliteSaver。"""
    global _conn, _checkpointer, _agent
    running_loop = asyncio.get_running_loop()
    async with _init_lock:
        if _checkpointer is not None and _checkpointer.loop is not running_loop:
            if _conn is not None:
                await _conn.close()
            _conn = None
            _checkpointer = None
            _agent = None

        if _agent is None or _checkpointer is None:
            DB_PATH.parent.mkdir(parents=True, exist_ok=True)
            _conn = await aiosqlite.connect(str(DB_PATH))
            _checkpointer = AsyncSqliteSaver(_conn)
            await _checkpointer.setup()
            _agent = create_agent(
                model=model,
                tools=[web_search],
                middleware=[
                    ToolRetryMiddleware(max_retries=2, tools=[web_search], on_failure="continue"),
                    ToolCallLimitMiddleware(run_limit=6, exit_behavior="continue"),
                    ModelCallLimitMiddleware(run_limit=10, exit_behavior="end"),
                ],
                checkpointer=_checkpointer,
                system_prompt=system_prompt,
            )
    return _agent, _checkpointer


async def close_agent() -> None:
    """关闭异步数据库连接，释放资源。"""
    global _conn, _checkpointer, _agent
    async with _init_lock:
        if _conn is not None:
            await _conn.close()
            _conn = None
        _checkpointer = None
        _agent = None


def _extract_text(content: Any) -> str:
    """兼容纯字符串与多模态内容块列表，安全提取文本片段。"""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for block in content:
            if isinstance(block, str):
                parts.append(block)
            elif isinstance(block, dict) and block.get("type") == "text":
                text = block.get("text")
                if isinstance(text, str):
                    parts.append(text)
        return "".join(parts)
    return ""


# 流式对话
async def search_recipes(prompt: str, image: str | None, thread_id: str):
    """异步流式调用 Agent 搜索食谱，避免阻塞事件循环。"""
    clean_prompt = (prompt or "").strip()
    clean_image = (image or "").strip()
    logger.info(f"[用户]: {clean_prompt}， image: {clean_image}, thread_id: {thread_id}")

    try:
        agent, _ = await _get_agent_and_checkpointer()

        if not clean_image:
            message = HumanMessage(content=clean_prompt)
        else:
            message = HumanMessage(content=[
                {"type": "image_url", "image_url": {"url": clean_image}},
                {"type": "text", "text": clean_prompt or DEFAULT_IMAGE_PROMPT},
            ])

        async for chunk, _metadata in agent.astream(
            {"messages": [message]},
            {"configurable": {"thread_id": thread_id}},
            stream_mode="messages",
        ):
            if isinstance(chunk, AIMessageChunk):
                text = _extract_text(chunk.content)
                if text:
                    yield text

    except asyncio.CancelledError:
        logger.info(f"流式对话已取消, thread_id: {thread_id}")
        raise
    except Exception:
        logger.exception(f"Agent 对话异常, thread_id: {thread_id}")
        yield "\n\n> ⚠️ **私厨服务暂不可用**：检索或生成食谱时出现异常，请稍后重试。"


# 清空会话
async def clear_messages(thread_id: str) -> None:
    """异步清空会话历史。"""
    logger.info(f"清空历史消息, thread_id: {thread_id}")
    _, checkpointer = await _get_agent_and_checkpointer()
    await checkpointer.adelete_thread(thread_id)


# 查询会话历史
async def get_messages(thread_id: str) -> list[dict[str, Any]]:
    """异步查询会话历史。"""
    logger.info(f"获取历史消息, thread_id: {thread_id}")
    _, checkpointer = await _get_agent_and_checkpointer()

    checkpoint = await checkpointer.aget({"configurable": {"thread_id": thread_id}})
    if not checkpoint:
        return []

    channel_values = checkpoint.get("channel_values")
    if not channel_values:
        return []

    messages = channel_values.get("messages", [])
    if not messages:
        return []

    result: list[dict[str, Any]] = []
    for msg in messages:
        if not msg.content:
            continue

        if isinstance(msg, HumanMessage):
            result.append({"role": "user", "content": msg.content})
        elif isinstance(msg, AIMessage):
            # 跳过仅有工具调用、无文本内容的中间消息
            if isinstance(msg.content, str) and not msg.content.strip():
                continue
            result.append({"role": "assistant", "content": msg.content})

    return result
