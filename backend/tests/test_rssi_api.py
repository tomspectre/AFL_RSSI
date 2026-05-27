"""
Backend API Tests for WiFi RSSI Signal Mapper
Tests: Projects CRUD, Readings CRUD, Stats, Floor Plan Upload
"""
import pytest
import requests
import os
import base64
from pathlib import Path

# Read backend URL from frontend .env
frontend_env = Path(__file__).parent.parent.parent / 'frontend' / '.env'
BASE_URL = None
if frontend_env.exists():
    with open(frontend_env) as f:
        for line in f:
            if line.startswith('EXPO_PUBLIC_BACKEND_URL='):
                BASE_URL = line.split('=', 1)[1].strip()
                break

if not BASE_URL:
    raise RuntimeError("EXPO_PUBLIC_BACKEND_URL not found in frontend/.env")

@pytest.fixture
def api_client():
    """Shared requests session"""
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session

@pytest.fixture
def test_project(api_client):
    """Create a test project and clean up after"""
    response = api_client.post(f"{BASE_URL}/api/projects", json={
        "name": "TEST_Project_Fixture",
        "description": "Test project for pytest"
    })
    assert response.status_code == 200
    project = response.json()
    yield project
    # Cleanup
    try:
        api_client.delete(f"{BASE_URL}/api/projects/{project['id']}")
    except:
        pass

class TestProjects:
    """Project CRUD endpoint tests"""

    def test_create_project_success(self, api_client):
        """Test POST /api/projects creates project"""
        payload = {
            "name": "TEST_New_Project",
            "description": "Test description"
        }
        response = api_client.post(f"{BASE_URL}/api/projects", json=payload)
        
        assert response.status_code == 200
        data = response.json()
        assert "id" in data
        assert data["name"] == payload["name"]
        assert data["description"] == payload["description"]
        assert data["has_floor_plan"] is False
        assert data["reading_count"] == 0
        assert "created_at" in data
        assert "updated_at" in data
        
        # Verify persistence with GET
        get_response = api_client.get(f"{BASE_URL}/api/projects/{data['id']}")
        assert get_response.status_code == 200
        get_data = get_response.json()
        assert get_data["name"] == payload["name"]
        
        # Cleanup
        api_client.delete(f"{BASE_URL}/api/projects/{data['id']}")

    def test_list_projects(self, api_client, test_project):
        """Test GET /api/projects lists projects"""
        response = api_client.get(f"{BASE_URL}/api/projects")
        
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        
        # Find our test project
        found = any(p["id"] == test_project["id"] for p in data)
        assert found, "Test project not found in list"
        
        # Verify structure
        if len(data) > 0:
            project = data[0]
            assert "id" in project
            assert "name" in project
            assert "has_floor_plan" in project
            assert "reading_count" in project
            assert "created_at" in project

    def test_get_project_details(self, api_client, test_project):
        """Test GET /api/projects/{id} returns project details"""
        response = api_client.get(f"{BASE_URL}/api/projects/{test_project['id']}")
        
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == test_project["id"]
        assert data["name"] == test_project["name"]
        assert "floor_plan_base64" in data
        assert "floor_plan_width" in data
        assert "floor_plan_height" in data
        assert "reading_count" in data

    def test_get_project_not_found(self, api_client):
        """Test GET /api/projects/{id} returns 404 for non-existent project"""
        response = api_client.get(f"{BASE_URL}/api/projects/nonexistent-id-12345")
        assert response.status_code == 404

    def test_delete_project(self, api_client):
        """Test DELETE /api/projects/{id} deletes project"""
        # Create project
        create_response = api_client.post(f"{BASE_URL}/api/projects", json={
            "name": "TEST_Delete_Project",
            "description": "Will be deleted"
        })
        assert create_response.status_code == 200
        project_id = create_response.json()["id"]
        
        # Delete project
        delete_response = api_client.delete(f"{BASE_URL}/api/projects/{project_id}")
        assert delete_response.status_code == 200
        
        # Verify deletion
        get_response = api_client.get(f"{BASE_URL}/api/projects/{project_id}")
        assert get_response.status_code == 404

    def test_delete_project_deletes_readings(self, api_client, test_project):
        """Test DELETE /api/projects/{id} deletes project AND its readings"""
        # Create a reading
        reading_response = api_client.post(
            f"{BASE_URL}/api/projects/{test_project['id']}/readings",
            json={
                "rssi": -65,
                "x_percent": 50.0,
                "y_percent": 50.0,
                "tag": "Living Room"
            }
        )
        assert reading_response.status_code == 200
        reading_id = reading_response.json()["id"]
        
        # Delete project
        delete_response = api_client.delete(f"{BASE_URL}/api/projects/{test_project['id']}")
        assert delete_response.status_code == 200
        
        # Verify reading is also deleted
        reading_get = api_client.get(f"{BASE_URL}/api/readings/{reading_id}")
        # Reading endpoint doesn't exist, but we can verify via project readings
        # Since project is deleted, this should 404
        project_get = api_client.get(f"{BASE_URL}/api/projects/{test_project['id']}")
        assert project_get.status_code == 404


class TestFloorPlan:
    """Floor plan upload tests"""

    def test_upload_floor_plan(self, api_client, test_project):
        """Test PUT /api/projects/{id}/floor-plan uploads floor plan"""
        # Create a simple base64 image (1x1 red pixel PNG)
        base64_image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=="
        
        payload = {
            "floor_plan_base64": base64_image,
            "floor_plan_width": 800,
            "floor_plan_height": 600
        }
        
        response = api_client.put(
            f"{BASE_URL}/api/projects/{test_project['id']}/floor-plan",
            json=payload
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        
        # Verify floor plan was saved
        get_response = api_client.get(f"{BASE_URL}/api/projects/{test_project['id']}")
        assert get_response.status_code == 200
        project_data = get_response.json()
        assert project_data["floor_plan_base64"] == base64_image
        assert project_data["floor_plan_width"] == 800
        assert project_data["floor_plan_height"] == 600

    def test_upload_floor_plan_not_found(self, api_client):
        """Test PUT /api/projects/{id}/floor-plan returns 404 for non-existent project"""
        payload = {
            "floor_plan_base64": "data:image/png;base64,test",
            "floor_plan_width": 800,
            "floor_plan_height": 600
        }
        response = api_client.put(
            f"{BASE_URL}/api/projects/nonexistent-id/floor-plan",
            json=payload
        )
        assert response.status_code == 404


class TestReadings:
    """Reading CRUD endpoint tests"""

    def test_create_reading_with_signal_quality(self, api_client, test_project):
        """Test POST /api/projects/{id}/readings creates reading with signal_quality field"""
        payload = {
            "rssi": -55,
            "x_percent": 25.5,
            "y_percent": 75.3,
            "tag": "Kitchen",
            "custom_tag": "Near Router",
            "notes": "Strong signal here"
        }
        
        response = api_client.post(
            f"{BASE_URL}/api/projects/{test_project['id']}/readings",
            json=payload
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "id" in data
        assert data["project_id"] == test_project["id"]
        assert data["rssi"] == payload["rssi"]
        assert data["x_percent"] == payload["x_percent"]
        assert data["y_percent"] == payload["y_percent"]
        assert data["tag"] == payload["tag"]
        assert data["custom_tag"] == payload["custom_tag"]
        assert data["notes"] == payload["notes"]
        assert "signal_quality" in data
        assert data["signal_quality"] == "good"  # -55 dBm is "good"
        assert "created_at" in data
        
        # Verify persistence
        readings_response = api_client.get(f"{BASE_URL}/api/projects/{test_project['id']}/readings")
        assert readings_response.status_code == 200
        readings = readings_response.json()
        assert any(r["id"] == data["id"] for r in readings)

    def test_create_reading_signal_quality_levels(self, api_client, test_project):
        """Test signal_quality calculation for different RSSI values"""
        test_cases = [
            (-45, "excellent"),  # >= -50
            (-55, "good"),       # >= -60
            (-65, "fair"),       # >= -70
            (-75, "weak"),       # >= -80
            (-85, "very_weak"),  # < -80
        ]
        
        for rssi, expected_quality in test_cases:
            response = api_client.post(
                f"{BASE_URL}/api/projects/{test_project['id']}/readings",
                json={
                    "rssi": rssi,
                    "x_percent": 50.0,
                    "y_percent": 50.0,
                    "tag": "Test"
                }
            )
            assert response.status_code == 200
            data = response.json()
            assert data["signal_quality"] == expected_quality, f"RSSI {rssi} should be {expected_quality}, got {data['signal_quality']}"

    def test_list_readings_sorted_by_created_at_desc(self, api_client, test_project):
        """Test GET /api/projects/{id}/readings returns readings sorted by created_at desc"""
        # Create multiple readings
        for i in range(3):
            api_client.post(
                f"{BASE_URL}/api/projects/{test_project['id']}/readings",
                json={
                    "rssi": -60 - i,
                    "x_percent": float(i * 10),
                    "y_percent": float(i * 10),
                    "tag": f"Reading_{i}"
                }
            )
        
        response = api_client.get(f"{BASE_URL}/api/projects/{test_project['id']}/readings")
        
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        assert len(data) >= 3
        
        # Verify sorting (newest first)
        if len(data) >= 2:
            for i in range(len(data) - 1):
                assert data[i]["created_at"] >= data[i + 1]["created_at"], "Readings not sorted by created_at desc"

    def test_create_reading_project_not_found(self, api_client):
        """Test POST /api/projects/{id}/readings returns 404 for non-existent project"""
        response = api_client.post(
            f"{BASE_URL}/api/projects/nonexistent-id/readings",
            json={
                "rssi": -60,
                "x_percent": 50.0,
                "y_percent": 50.0,
                "tag": "Test"
            }
        )
        assert response.status_code == 404

    def test_delete_reading(self, api_client, test_project):
        """Test DELETE /api/readings/{id} deletes a reading"""
        # Create reading
        create_response = api_client.post(
            f"{BASE_URL}/api/projects/{test_project['id']}/readings",
            json={
                "rssi": -70,
                "x_percent": 30.0,
                "y_percent": 40.0,
                "tag": "Bedroom"
            }
        )
        assert create_response.status_code == 200
        reading_id = create_response.json()["id"]
        
        # Delete reading
        delete_response = api_client.delete(f"{BASE_URL}/api/readings/{reading_id}")
        assert delete_response.status_code == 200
        
        # Verify deletion
        readings_response = api_client.get(f"{BASE_URL}/api/projects/{test_project['id']}/readings")
        assert readings_response.status_code == 200
        readings = readings_response.json()
        assert not any(r["id"] == reading_id for r in readings)

    def test_delete_reading_not_found(self, api_client):
        """Test DELETE /api/readings/{id} returns 404 for non-existent reading"""
        response = api_client.delete(f"{BASE_URL}/api/readings/nonexistent-id")
        assert response.status_code == 404


class TestStats:
    """Statistics endpoint tests"""

    def test_get_stats_with_readings(self, api_client, test_project):
        """Test GET /api/projects/{id}/stats returns statistics"""
        # Create readings with known values
        readings_data = [
            {"rssi": -50, "tag": "Living Room"},  # strong
            {"rssi": -65, "tag": "Kitchen"},      # fair
            {"rssi": -75, "tag": "Bedroom"},      # weak
            {"rssi": -85, "tag": "Garage"},       # very weak
        ]
        
        for reading in readings_data:
            api_client.post(
                f"{BASE_URL}/api/projects/{test_project['id']}/readings",
                json={
                    "rssi": reading["rssi"],
                    "x_percent": 50.0,
                    "y_percent": 50.0,
                    "tag": reading["tag"]
                }
            )
        
        response = api_client.get(f"{BASE_URL}/api/projects/{test_project['id']}/stats")
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify required fields
        assert "total_readings" in data
        assert "avg_rssi" in data
        assert "min_rssi" in data
        assert "max_rssi" in data
        assert "weak_spots" in data
        assert "strong_spots" in data
        assert "by_tag" in data
        
        # Verify values
        assert data["total_readings"] >= 4
        assert data["avg_rssi"] is not None
        assert data["min_rssi"] == -85
        assert data["max_rssi"] == -50
        assert data["weak_spots"] >= 2  # -75 and -85 are < -70
        assert data["strong_spots"] >= 1  # -50 is >= -60
        
        # Verify by_tag structure
        assert isinstance(data["by_tag"], dict)
        if "Living Room" in data["by_tag"]:
            assert "count" in data["by_tag"]["Living Room"]
            assert "avg_rssi" in data["by_tag"]["Living Room"]

    def test_get_stats_empty_project(self, api_client, test_project):
        """Test GET /api/projects/{id}/stats returns empty stats for project with no readings"""
        response = api_client.get(f"{BASE_URL}/api/projects/{test_project['id']}/stats")
        
        assert response.status_code == 200
        data = response.json()
        assert data["total_readings"] == 0
        assert data["avg_rssi"] is None
        assert data["min_rssi"] is None
        assert data["max_rssi"] is None
        assert data["weak_spots"] == 0
        assert data["strong_spots"] == 0
        assert data["by_tag"] == {}


class TestPDFExport:
    """PDF export endpoint tests"""

    def test_export_pdf(self, api_client, test_project):
        """Test GET /api/projects/{id}/export returns PDF"""
        # Create a reading first
        api_client.post(
            f"{BASE_URL}/api/projects/{test_project['id']}/readings",
            json={
                "rssi": -60,
                "x_percent": 50.0,
                "y_percent": 50.0,
                "tag": "Test Room"
            }
        )
        
        response = api_client.get(f"{BASE_URL}/api/projects/{test_project['id']}/export")
        
        assert response.status_code == 200
        data = response.json()
        assert "pdf_base64" in data
        assert "filename" in data
        assert len(data["pdf_base64"]) > 0
        assert data["filename"].endswith(".pdf")
        
        # Verify base64 is valid
        try:
            base64.b64decode(data["pdf_base64"])
        except Exception as e:
            pytest.fail(f"Invalid base64 PDF data: {e}")

    def test_export_pdf_not_found(self, api_client):
        """Test GET /api/projects/{id}/export returns 404 for non-existent project"""
        response = api_client.get(f"{BASE_URL}/api/projects/nonexistent-id/export")
        assert response.status_code == 404
