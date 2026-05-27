from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone
import base64
import io

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


# --- Models ---

class ProjectCreate(BaseModel):
    name: str
    description: str = ""

class FloorPlanUpload(BaseModel):
    floor_plan_base64: str
    floor_plan_width: int
    floor_plan_height: int

class ProjectResponse(BaseModel):
    id: str
    name: str
    description: str
    has_floor_plan: bool
    reading_count: int
    created_at: str
    updated_at: str

class ProjectDetailResponse(BaseModel):
    id: str
    name: str
    description: str
    floor_plan_base64: Optional[str] = None
    floor_plan_width: Optional[int] = None
    floor_plan_height: Optional[int] = None
    reading_count: int
    created_at: str
    updated_at: str

class ReadingCreate(BaseModel):
    rssi: int
    x_percent: float
    y_percent: float
    tag: str
    custom_tag: Optional[str] = None
    notes: Optional[str] = None

class ReadingResponse(BaseModel):
    id: str
    project_id: str
    rssi: int
    x_percent: float
    y_percent: float
    tag: str
    custom_tag: Optional[str] = None
    notes: Optional[str] = None
    signal_quality: str
    created_at: str

class ExportResponse(BaseModel):
    pdf_base64: str
    filename: str

class SignalFeedEntry(BaseModel):
    rssi: int
    ssid: Optional[str] = None
    bssid: Optional[str] = None
    source: str = "manual"  # manual, shortcut, router, script


# --- Helpers ---

def get_signal_quality(rssi: int) -> str:
    if rssi >= -50:
        return "excellent"
    elif rssi >= -60:
        return "good"
    elif rssi >= -70:
        return "fair"
    elif rssi >= -80:
        return "weak"
    return "very_weak"

def get_signal_color_rgb(rssi: int) -> tuple:
    if rssi >= -60:
        return (16, 185, 129)
    elif rssi >= -80:
        return (245, 158, 11)
    return (239, 68, 68)


# --- Project Endpoints ---

@api_router.post("/projects", response_model=ProjectResponse)
async def create_project(data: ProjectCreate):
    now = datetime.now(timezone.utc).isoformat()
    project = {
        "id": str(uuid.uuid4()),
        "name": data.name,
        "description": data.description,
        "floor_plan_base64": None,
        "floor_plan_width": None,
        "floor_plan_height": None,
        "created_at": now,
        "updated_at": now,
    }
    await db.projects.insert_one(project)
    return ProjectResponse(
        id=project["id"], name=project["name"], description=project["description"],
        has_floor_plan=False, reading_count=0,
        created_at=project["created_at"], updated_at=project["updated_at"],
    )

@api_router.get("/projects", response_model=List[ProjectResponse])
async def list_projects():
    projects = await db.projects.find({}, {"_id": 0, "floor_plan_base64": 0}).to_list(100)
    result = []
    for p in projects:
        count = await db.readings.count_documents({"project_id": p["id"]})
        result.append(ProjectResponse(
            id=p["id"], name=p["name"], description=p.get("description", ""),
            has_floor_plan=p.get("floor_plan_width") is not None,
            reading_count=count,
            created_at=p["created_at"], updated_at=p["updated_at"],
        ))
    return result

@api_router.get("/projects/{project_id}", response_model=ProjectDetailResponse)
async def get_project(project_id: str):
    project = await db.projects.find_one({"id": project_id}, {"_id": 0})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    count = await db.readings.count_documents({"project_id": project_id})
    return ProjectDetailResponse(
        id=project["id"], name=project["name"],
        description=project.get("description", ""),
        floor_plan_base64=project.get("floor_plan_base64"),
        floor_plan_width=project.get("floor_plan_width"),
        floor_plan_height=project.get("floor_plan_height"),
        reading_count=count,
        created_at=project["created_at"], updated_at=project["updated_at"],
    )

@api_router.put("/projects/{project_id}/floor-plan")
async def upload_floor_plan(project_id: str, data: FloorPlanUpload):
    project = await db.projects.find_one({"id": project_id}, {"_id": 0})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    await db.projects.update_one(
        {"id": project_id},
        {"$set": {
            "floor_plan_base64": data.floor_plan_base64,
            "floor_plan_width": data.floor_plan_width,
            "floor_plan_height": data.floor_plan_height,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }}
    )
    return {"status": "ok", "message": "Floor plan uploaded"}

@api_router.delete("/projects/{project_id}")
async def delete_project(project_id: str):
    result = await db.projects.delete_one({"id": project_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Project not found")
    await db.readings.delete_many({"project_id": project_id})
    return {"status": "ok"}


# --- Reading Endpoints ---

@api_router.post("/projects/{project_id}/readings", response_model=ReadingResponse)
async def create_reading(project_id: str, data: ReadingCreate):
    project = await db.projects.find_one({"id": project_id}, {"_id": 0, "floor_plan_base64": 0})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    reading = {
        "id": str(uuid.uuid4()),
        "project_id": project_id,
        "rssi": data.rssi,
        "x_percent": data.x_percent,
        "y_percent": data.y_percent,
        "tag": data.tag,
        "custom_tag": data.custom_tag,
        "notes": data.notes,
        "signal_quality": get_signal_quality(data.rssi),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.readings.insert_one(reading)
    return ReadingResponse(**{k: v for k, v in reading.items() if k != "_id"})

@api_router.get("/projects/{project_id}/readings", response_model=List[ReadingResponse])
async def list_readings(project_id: str):
    readings = await db.readings.find({"project_id": project_id}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [ReadingResponse(**r) for r in readings]

@api_router.delete("/readings/{reading_id}")
async def delete_reading(reading_id: str):
    result = await db.readings.delete_one({"id": reading_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Reading not found")
    return {"status": "ok"}


# --- Stats Endpoint ---

@api_router.get("/projects/{project_id}/stats")
async def get_project_stats(project_id: str):
    readings = await db.readings.find({"project_id": project_id}, {"_id": 0}).to_list(1000)
    if not readings:
        return {"total_readings": 0, "avg_rssi": None, "min_rssi": None, "max_rssi": None, "weak_spots": 0, "strong_spots": 0, "by_tag": {}}

    rssi_values = [r["rssi"] for r in readings]
    by_tag = {}
    for r in readings:
        tag = r.get("custom_tag") or r["tag"]
        if tag not in by_tag:
            by_tag[tag] = {"count": 0, "total_rssi": 0}
        by_tag[tag]["count"] += 1
        by_tag[tag]["total_rssi"] += r["rssi"]

    for tag in by_tag:
        by_tag[tag]["avg_rssi"] = round(by_tag[tag]["total_rssi"] / by_tag[tag]["count"], 1)
        del by_tag[tag]["total_rssi"]

    return {
        "total_readings": len(readings),
        "avg_rssi": round(sum(rssi_values) / len(rssi_values), 1),
        "min_rssi": min(rssi_values),
        "max_rssi": max(rssi_values),
        "weak_spots": sum(1 for r in rssi_values if r < -70),
        "strong_spots": sum(1 for r in rssi_values if r >= -60),
        "by_tag": by_tag,
    }


# --- Signal Feed (external sources: Shortcuts, scripts, routers) ---

@api_router.post("/signal-feed")
async def post_signal_feed(data: SignalFeedEntry):
    entry = {
        "rssi": data.rssi,
        "ssid": data.ssid,
        "bssid": data.bssid,
        "source": data.source,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    await db.signal_feed.insert_one(entry)
    # Keep only recent entries (last 200)
    count = await db.signal_feed.count_documents({})
    if count > 200:
        oldest = await db.signal_feed.find({}, {"_id": 1}).sort("timestamp", 1).limit(count - 200).to_list(count - 200)
        if oldest:
            ids = [o["_id"] for o in oldest]
            await db.signal_feed.delete_many({"_id": {"$in": ids}})
    return {"status": "ok", "rssi": data.rssi, "timestamp": entry["timestamp"]}

@api_router.get("/signal-feed")
async def get_signal_feed(limit: int = 60):
    entries = await db.signal_feed.find(
        {}, {"_id": 0}
    ).sort("timestamp", -1).limit(min(limit, 120)).to_list(min(limit, 120))
    return list(reversed(entries))


# --- PDF Export ---

@api_router.get("/projects/{project_id}/export")
async def export_project(project_id: str):
    from PIL import Image as PILImage, ImageDraw
    from reportlab.lib.pagesizes import letter, landscape
    from reportlab.pdfgen import canvas
    from reportlab.lib.units import inch
    from reportlab.lib.colors import HexColor
    from reportlab.lib.utils import ImageReader

    project = await db.projects.find_one({"id": project_id}, {"_id": 0})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    readings = await db.readings.find({"project_id": project_id}, {"_id": 0}).sort("created_at", -1).to_list(1000)

    pdf_buffer = io.BytesIO()
    c = canvas.Canvas(pdf_buffer, pagesize=landscape(letter))
    width, height = landscape(letter)

    # Title page
    c.setFont("Helvetica-Bold", 24)
    c.drawString(0.75 * inch, height - 0.75 * inch, f"WiFi Signal Report: {project['name']}")
    c.setFont("Helvetica", 12)
    c.drawString(0.75 * inch, height - 1.1 * inch, f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}")
    c.drawString(0.75 * inch, height - 1.35 * inch, f"Total Readings: {len(readings)}")

    if readings:
        avg_rssi = sum(r["rssi"] for r in readings) / len(readings)
        min_rssi = min(r["rssi"] for r in readings)
        max_rssi = max(r["rssi"] for r in readings)
        c.drawString(0.75 * inch, height - 1.6 * inch,
                     f"Average RSSI: {avg_rssi:.1f} dBm | Min: {min_rssi} dBm | Max: {max_rssi} dBm")

    # Floor plan with readings overlay
    if project.get("floor_plan_base64"):
        try:
            img_data = project["floor_plan_base64"]
            if "," in img_data:
                img_data = img_data.split(",")[1]
            img_bytes = base64.b64decode(img_data)
            pil_img = PILImage.open(io.BytesIO(img_bytes)).convert("RGBA")
            draw = ImageDraw.Draw(pil_img)
            img_w, img_h = pil_img.size

            for r in readings:
                x = int(r["x_percent"] / 100 * img_w)
                y = int(r["y_percent"] / 100 * img_h)
                color = get_signal_color_rgb(r["rssi"])
                radius = max(img_w, img_h) // 50
                draw.ellipse([x - radius, y - radius, x + radius, y + radius],
                             fill=(*color, 200), outline=(255, 255, 255, 255), width=3)
                try:
                    draw.text((x + radius + 5, y - 8), f"{r['rssi']}dBm", fill=(0, 0, 0, 255))
                except Exception:
                    pass

            annotated_buffer = io.BytesIO()
            pil_img.save(annotated_buffer, format="PNG")
            annotated_buffer.seek(0)

            img_reader = ImageReader(annotated_buffer)
            max_w = width - 1.5 * inch
            max_h = height - 2.5 * inch
            scale = min(max_w / img_w, max_h / img_h)
            draw_w = img_w * scale
            draw_h = img_h * scale
            x_offset = (width - draw_w) / 2
            c.drawImage(img_reader, x_offset, height - 2 * inch - draw_h, draw_w, draw_h)
        except Exception as e:
            logger.error(f"Error drawing floor plan: {e}")
            c.drawString(0.75 * inch, height - 2.5 * inch, "Error loading floor plan image")

    # Readings table page
    c.showPage()
    c.setFont("Helvetica-Bold", 18)
    c.drawString(0.75 * inch, height - 0.75 * inch, "Signal Readings Detail")
    y_pos = height - 1.25 * inch
    c.setFont("Helvetica-Bold", 10)
    headers = ["#", "Tag", "RSSI (dBm)", "Quality", "Location", "Time"]
    x_positions = [0.75 * inch, 1.25 * inch, 3.5 * inch, 5 * inch, 6.25 * inch, 8 * inch]
    for i, header in enumerate(headers):
        c.drawString(x_positions[i], y_pos, header)
    y_pos -= 0.25 * inch
    c.line(0.75 * inch, y_pos + 0.1 * inch, width - 0.75 * inch, y_pos + 0.1 * inch)

    c.setFont("Helvetica", 9)
    for idx, r in enumerate(readings):
        if y_pos < 1 * inch:
            c.showPage()
            y_pos = height - 0.75 * inch
            c.setFont("Helvetica", 9)
        tag_label = r.get("custom_tag") or r["tag"]
        quality = get_signal_quality(r["rssi"]).replace("_", " ").title()
        location = f"({r['x_percent']:.1f}%, {r['y_percent']:.1f}%)"
        time_str = r["created_at"][:19].replace("T", " ")
        row = [str(idx + 1), tag_label, str(r["rssi"]), quality, location, time_str]
        for i, val in enumerate(row):
            c.drawString(x_positions[i], y_pos, val)
        y_pos -= 0.22 * inch

    # Legend page
    c.showPage()
    c.setFont("Helvetica-Bold", 16)
    c.drawString(0.75 * inch, height - 0.75 * inch, "Signal Strength Legend")
    legend_y = height - 1.5 * inch
    legend_items = [
        ("Excellent (>= -50 dBm)", "#10B981"),
        ("Good (-50 to -60 dBm)", "#10B981"),
        ("Fair (-60 to -70 dBm)", "#F59E0B"),
        ("Weak (-70 to -80 dBm)", "#F59E0B"),
        ("Very Weak (< -80 dBm)", "#EF4444"),
    ]
    for label, color in legend_items:
        c.setFillColor(HexColor(color))
        c.circle(1 * inch, legend_y + 0.05 * inch, 0.15 * inch, fill=1)
        c.setFillColor(HexColor("#000000"))
        c.setFont("Helvetica", 12)
        c.drawString(1.5 * inch, legend_y, label)
        legend_y -= 0.35 * inch

    c.save()
    pdf_buffer.seek(0)
    pdf_base64 = base64.b64encode(pdf_buffer.read()).decode()
    filename = f"wifi_report_{project['name'].replace(' ', '_')}_{datetime.now(timezone.utc).strftime('%Y%m%d')}.pdf"
    return ExportResponse(pdf_base64=pdf_base64, filename=filename)


# --- App Setup ---

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
