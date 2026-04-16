import os
import shutil
import subprocess
import uuid
from datetime import datetime
from pathlib import Path

from flask import Flask, abort, jsonify, send_from_directory
from flask_cors import CORS


app = Flask(__name__)
CORS(app)

FIREFOX_URL = os.getenv("FIREFOX_URL", "http://localhost:5800")
FIREFOX_CONTAINER_NAME = os.getenv("FIREFOX_CONTAINER_NAME", "firefox")
DOWNLOADS_DIR = Path(os.getenv("DOWNLOADS_DIR", "./downloads")).resolve()
STORAGE_MODE = os.getenv("STORAGE_MODE", "virtual").lower()  # "virtual" or "local"

DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)

# Session management
SESSIONS = {}  # {session_id: {"created": datetime, "files": set()}}
CURRENT_SESSION = None


def is_virtual_storage():
    """Check if using virtual (RAM) storage or local storage"""
    return STORAGE_MODE == "virtual"


def get_storage_info_text():
    """Get storage mode description"""
    if is_virtual_storage():
        return "Virtual (In-Memory/tmpfs)"
    else:
        return "Local Disk Storage"


def create_session():
    """Create a new session and returns session ID"""
    global CURRENT_SESSION
    session_id = str(uuid.uuid4())
    CURRENT_SESSION = session_id
    SESSIONS[session_id] = {
        "created": datetime.now().isoformat(),
        "files": set(),
        "size": 0,
        "storage_mode": STORAGE_MODE,
    }
    return session_id


def get_current_session():
    """Get current active session ID"""
    return CURRENT_SESSION


def register_file(filename, size=0):
    """Track a file in the current session"""
    session_id = get_current_session()
    if session_id and session_id in SESSIONS:
        SESSIONS[session_id]["files"].add(filename)
        SESSIONS[session_id]["size"] += size


def get_download_path(filename):
    candidate = (DOWNLOADS_DIR / filename).resolve()
    if candidate.parent != DOWNLOADS_DIR:
        abort(400, description="Invalid file path")
    if not candidate.exists() or not candidate.is_file():
        abort(404, description="File not found")
    return candidate


def format_file_entry(file_path):
    stats = file_path.stat()
    return {
        "name": file_path.name,
        "size": stats.st_size,
        "modified": datetime.fromtimestamp(stats.st_mtime).isoformat(),
        "downloadUrl": f"/files/{file_path.name}/download",
        "storage": STORAGE_MODE,
    }


@app.route("/session", methods=["GET"])
def get_session_info():
    """Get current session info"""
    session_id = get_current_session()
    if session_id and session_id in SESSIONS:
        session_data = SESSIONS[session_id]
        return jsonify(
            {
                "session_id": session_id,
                "created": session_data["created"],
                "files_count": len(session_data["files"]),
                "total_size": session_data["size"],
                "storage_type": get_storage_info_text(),
                "storage_mode": STORAGE_MODE,
                "persistence": "session-only" if is_virtual_storage() else "permanent",
            }
        )
    return jsonify({"error": "No active session"}), 404


@app.route("/start-session", methods=["POST"])
def start_session():
    """Start a new session - downloads stored based on STORAGE_MODE"""
    session_id = create_session()
    
    return jsonify(
        {
            "message": "Firefox session is ready",
            "url": FIREFOX_URL,
            "session_id": session_id,
            "storage_type": get_storage_info_text(),
            "storage_mode": STORAGE_MODE,
            "persistence": "session-only (auto-delete)" if is_virtual_storage() else "permanent (saved to disk)",
            "note": f"Downloads stored in {get_storage_info_text()}",
        }
    )


@app.route("/end-session", methods=["POST"])
def end_session():
    """End session - cleans up files based on storage mode"""
    session_id = get_current_session()
    cleanup_message = ""
    
    try:
        # Clear files only if using virtual storage
        if is_virtual_storage():
            if DOWNLOADS_DIR.exists():
                for file_path in DOWNLOADS_DIR.iterdir():
                    if file_path.is_file():
                        file_path.unlink()
                    elif file_path.is_dir():
                        shutil.rmtree(file_path)
            cleanup_message = "All virtual downloads cleared from RAM."
        else:
            cleanup_message = "Local storage mode: Files kept on disk."
        
        # Record session cleanup
        if session_id and session_id in SESSIONS:
            SESSIONS[session_id]["cleaned_up"] = True
        
        # Stop Firefox container
        completed = subprocess.run(
            ["docker", "stop", FIREFOX_CONTAINER_NAME],
            capture_output=True,
            text=True,
            check=False,
        )

        if completed.returncode == 0:
            return jsonify(
                {
                    "message": f"Session ended. Container '{FIREFOX_CONTAINER_NAME}' stopped successfully. {cleanup_message}",
                    "session_id": session_id,
                    "storage_mode": STORAGE_MODE,
                }
            )

        return jsonify(
            {
                "message": (
                    f"Session ended but could not stop container '{FIREFOX_CONTAINER_NAME}'. "
                    f"{cleanup_message}"
                )
            }
        ), 400
    except Exception as e:
        return jsonify(
            {
                "message": f"Error ending session: {str(e)}",
                "cleanup_attempted": True,
                "storage_mode": STORAGE_MODE,
            }
        ), 500


@app.route("/files", methods=["GET"])
def list_files():
    files = []
    session_id = get_current_session()
    
    if DOWNLOADS_DIR.exists():
        files = [
            format_file_entry(file_path)
            for file_path in DOWNLOADS_DIR.iterdir()
            if file_path.is_file()
        ]
    
    files.sort(key=lambda entry: entry["modified"], reverse=True)
    
    # Add session metadata
    session_info = {}
    if session_id and session_id in SESSIONS:
        session_data = SESSIONS[session_id]
        session_info = {
            "session_id": session_id,
            "storage_type": "virtual (in-memory)",
            "persistence": "cleared on session end",
            "total_size": session_data["size"],
        }
    
    return jsonify({
        "files": files,
        "session": session_info,
        "count": len(files),
    })


@app.route("/files/<path:filename>/download", methods=["GET"])
def download_file(filename):
    file_path = get_download_path(filename)
    session_id = get_current_session()
    
    if session_id and session_id in SESSIONS:
        SESSIONS[session_id]["files"].add(filename)
    
    return send_from_directory(DOWNLOADS_DIR, file_path.name, as_attachment=True)


@app.route("/files/<path:filename>", methods=["DELETE"])
def delete_file(filename):
    file_path = get_download_path(filename)
    file_path.unlink()
    
    session_id = get_current_session()
    if session_id and session_id in SESSIONS:
        SESSIONS[session_id]["files"].discard(filename)
    
    return jsonify({"message": f"Deleted {file_path.name} from virtual storage"})


@app.route("/storage-info", methods=["GET"])
def storage_info():
    """Get information about the storage system"""
    session_id = get_current_session()
    total_size = 0
    file_count = 0
    
    if DOWNLOADS_DIR.exists():
        for file_path in DOWNLOADS_DIR.iterdir():
            if file_path.is_file():
                total_size += file_path.stat().st_size
                file_count += 1
    
    return jsonify({
        "storage_type": get_storage_info_text(),
        "storage_mode": STORAGE_MODE,
        "location": "Container RAM (tmpfs)" if is_virtual_storage() else "Host Disk (./downloads)",
        "max_size": "1GB (configurable)" if is_virtual_storage() else "Unlimited",
        "current_usage": {
            "files": file_count,
            "size_bytes": total_size,
            "size_mb": round(total_size / (1024 * 1024), 2),
        },
        "session": {
            "id": session_id,
            "active": session_id is not None,
        },
        "persistence": "Cleared on session end or container restart" if is_virtual_storage() else "Persistent (files saved)",
        "privacy_note": "Virtual mode: No disk traces. Local mode: Files written to disk.",
    })


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
