import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.agents.personal_chief import close_agent
from app.api.v1 import chat, oss
from app.common.logger import setup_logging

# 初始化日志配置
setup_logging()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """管理应用生命周期，退出时关闭异步数据库连接。"""
    yield
    await close_agent()


app = FastAPI(
    title="Personal Chief API",
    description="一款懂你的AI私厨指导",
    version="0.1.0",
    lifespan=lifespan,
)

# 1. 配置跨域资源共享（CORS）
# 插件开发中，由于请求来自浏览器拓展环境，必须正确配置 CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 2. 挂载路由
app.include_router(chat.router, prefix="/api/v1", tags=["对话"])
app.include_router(oss.router, prefix="/api/v1", tags=["申请上传签名url"])

# 3. 挂载前端资源（优先挂载构建产物 assets，其余交由 SPA fallback 处理）
static_dir = os.path.join(os.path.dirname(__file__), "static")
assets_dir = os.path.join(static_dir, "assets")
if os.path.exists(assets_dir):
    app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")


# 前端 fallback 路由 - 只处理非 API 请求
@app.get("/{path:path}", include_in_schema=False)
async def sever_frontend(path: str):
    # 排除 API 路径（FastAPI {path:path} 不含前导斜杠）
    if path == "api" or path.startswith("api/"):
        return JSONResponse({"error": "Not Found"}, status_code=404)
    # 如果请求的是静态文件，直接返回（防止路径穿越）
    if path:
        resolved_static = os.path.realpath(static_dir)
        file_path = os.path.realpath(os.path.join(static_dir, path))
        if file_path.startswith(resolved_static + os.sep) and os.path.isfile(file_path):
            return FileResponse(file_path)
    # 否则返回 index.html（SPA fallback）
    index_path = os.path.join(static_dir, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return {"message": "你的独家私厨上线了！", "status": "OK"}


if __name__ == "__main__":
    import uvicorn
    # 启动命令：python -m app.main
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
