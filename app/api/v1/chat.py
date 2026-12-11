from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from app.models.schemas import ChatRequest
from app.agents.personal_chief import search_recipes, get_messages, clear_messages

router = APIRouter()


@router.post("/chat/stream")
async def chat_endpoint(request: ChatRequest):
    """流式对话"""
    if not request.thread_id.strip():
        raise HTTPException(status_code=400, detail="thread_id 不能为空")
    if not request.message.strip() and not (request.image_url or "").strip():
        raise HTTPException(status_code=400, detail="请输入食材描述或上传食材照片")

    return StreamingResponse(
        search_recipes(request.message, request.image_url, request.thread_id),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/chat/messages")
async def get_chat_messages(thread_id: str):
    """获取历史消息"""
    messages = await get_messages(thread_id)
    return {"messages": messages}


@router.delete("/chat/messages")
async def delete_chat_messages(thread_id: str):
    """删除历史消息"""
    await clear_messages(thread_id)
    return {"success": True}
