from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.core.config import get_settings
from app.routers import enterprise, health, interviews, profile, public_invites, reports, resume, tts
settings = get_settings()
app = FastAPI(title=settings.app_name, version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=500, content={"detail": str(exc) or "Internal server error"})
app.include_router(health.router)
app.include_router(profile.router)
app.include_router(enterprise.router)
app.include_router(public_invites.router)
app.include_router(resume.router)
app.include_router(interviews.router)
app.include_router(reports.router)
app.include_router(tts.router)
