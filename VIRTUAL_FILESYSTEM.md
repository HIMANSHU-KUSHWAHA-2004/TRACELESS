# Virtual File System - Implementation Guide

## Overview

The application now implements a **Virtual File System** where all browser downloads are stored in container RAM (memory) instead of physical disk storage. This ensures:

✅ **No local disk writes** - Downloads exist only in container memory  
✅ **Session-based persistence** - Files persist during the session  
✅ **Automatic cleanup** - All files are cleared when the session ends  
✅ **Privacy-focused** - No file traces left behind after use  

---

## How It Works

### Architecture

```
Firefox Browser
    ↓ (downloads)
Container RAM (tmpfs volume: 1GB)
    ↓ (mounted)
Flask Backend (reads files)
    ↓ (API)
Frontend React App (displays files)
```

### Storage Location

- **Type**: tmpfs (temporary filesystem)
- **Location**: Container memory (RAM)
- **Size Limit**: 1GB (configurable in docker-compose.yml)
- **Persistence**: Cleared on session end or container restart
- **Host Disk**: Nothing written to host filesystem

---

## Backend API Changes

### New Endpoints

#### 1. **GET `/session`**
Get current session information.

```bash
curl http://localhost:5000/session
```

**Response:**
```json
{
  "session_id": "uuid-here",
  "created": "2026-04-17T10:30:00.000000",
  "files_count": 3,
  "total_size": 5242880,
  "storage_type": "virtual (in-memory)",
  "persistence": "session-only"
}
```

#### 2. **POST `/start-session`** (Updated)
Start a new session with virtual filesystem enabled.

```bash
curl -X POST http://localhost:5000/start-session
```

**New Response Fields:**
```json
{
  "message": "Firefox session is ready",
  "url": "http://localhost:5800",
  "session_id": "uuid-here",
  "storage": "virtual (in-memory container RAM)",
  "note": "All downloads will be stored in container RAM and cleared when session ends"
}
```

#### 3. **POST `/end-session`** (Updated)
End session and clear all virtual downloads.

```bash
curl -X POST http://localhost:5000/end-session
```

**Enhanced Response:**
```json
{
  "message": "Session ended. Container 'firefox' stopped successfully. All virtual downloads cleared.",
  "session_id": "uuid-here"
}
```

#### 4. **GET `/storage-info`** (New)
Get detailed information about virtual storage usage.

```bash
curl http://localhost:5000/storage-info
```

**Response:**
```json
{
  "storage_type": "Virtual Filesystem (In-Memory)",
  "location": "Container RAM (tmpfs)",
  "max_size": "1GB",
  "current_usage": {
    "files": 3,
    "size_bytes": 5242880,
    "size_mb": 5.0
  },
  "session": {
    "id": "uuid-here",
    "active": true
  },
  "persistence": "Cleared on session end or container restart",
  "privacy_note": "No files are written to disk; all downloads exist only in container memory"
}
```

#### 5. **GET `/files`** (Updated)
List all downloads - now includes virtual storage metadata.

```bash
curl http://localhost:5000/files
```

**Enhanced Response:**
```json
{
  "files": [
    {
      "name": "document.pdf",
      "size": 1048576,
      "modified": "2026-04-17T10:35:00",
      "downloadUrl": "/files/document.pdf/download",
      "virtual": true
    }
  ],
  "session": {
    "session_id": "uuid-here",
    "storage_type": "virtual (in-memory)",
    "persistence": "cleared on session end",
    "total_size": 1048576
  },
  "count": 1
}
```

---

## Docker Configuration Changes

### docker-compose.yml Updates

**1. volumes section (new)**
```yaml
volumes:
  firefox_downloads:
    driver: local
    driver_opts:
      type: tmpfs
      device: tmpfs
      o: "size=1g"  # 1GB max size
```

**2. Firefox service**
```yaml
firefox:
  volumes:
    - firefox_downloads:/config/downloads  # tmpfs instead of ./downloads
  environment:
    - MOZ_DISABLE_AUTO_UPDATE=1
```

**3. Backend service**
```yaml
backend:
  volumes:
    - firefox_downloads:/app/downloads  # Shared tmpfs volume
  environment:
    SESSION_CLEANUP: "true"
```

---

## Usage Flow

### 1. Start Session
```bash
POST /start-session
```
- Creates new session ID
- Initializes empty virtual filesystem
- Returns Firefox noVNC URL and session details

### 2. User Downloads Files
- Firefox downloads → Container RAM (tmpfs)
- Backend tracks downloads in session
- Frontend can list files via `GET /files`

### 3. Check Storage Usage
```bash
GET /storage-info
```
- Verify current RAM usage
- Confirm session is active
- Check file count

### 4. End Session
```bash
POST /end-session
```
- **All files deleted from RAM**
- Firefox container stopped
- Session marked as cleaned up
- Container restart would also clear files

---

## Security & Privacy Benefits

| Aspect | Benefit |
|--------|---------|
| **No Disk Traces** | Downloaded files never touch host filesystem |
| **Session Cleanup** | All files deleted when session ends |
| **Container Isolation** | Each container session is isolated |
| **Memory-Only** | Files exist only in RAM while session active |
| **No Persistence** | Container restart clears everything |

---

## Configuration

### Adjust Virtual Filesystem Size

Edit `docker-compose.yml`:
```yaml
volumes:
  firefox_downloads:
    driver_opts:
      o: "size=2g"  # Change 1g to 2g for 2GB limit
```

### Session Cleanup Behavior

The system automatically:
1. Cleans up files on `POST /end-session`
2. Cleans up files on container stop
3. Cleans up files on container restart
4. **Never writes to host disk**

---

## Frontend Integration Example

```javascript
// Start session
async function startSession() {
  const res = await fetch('http://localhost:5000/start-session', { 
    method: 'POST' 
  });
  const data = await res.json();
  console.log('Session:', data.session_id);
  console.log('Storage:', data.storage);
}

// Check storage info
async function checkStorage() {
  const res = await fetch('http://localhost:5000/storage-info');
  const data = await res.json();
  console.log('Files:', data.current_usage.files);
  console.log('Size (MB):', data.current_usage.size_mb);
}

// End session (clears all files)
async function endSession() {
  const res = await fetch('http://localhost:5000/end-session', { 
    method: 'POST' 
  });
  const data = await res.json();
  console.log(data.message);
}
```

---

## Troubleshooting

### Issue: Files persist after session end
**Solution**: Ensure you're calling `POST /end-session` or restarting containers.

### Issue: tmpfs error on Windows
**Solution**: Docker Desktop for Windows handles tmpfs automatically.

### Issue: Storage full
**Solution**: Increase `size` parameter in docker-compose.yml or clean up old sessions.

### Issue: Docker socket error on startup
**Solution**: Backend container needs access to Docker API for session management.

---

## Next Steps

1. **Rebuild containers** with the new configuration
2. **Test virtual downloads** through Firefox
3. **Monitor `/storage-info`** endpoint for usage
4. **Call `/end-session`** to verify cleanup works
5. **Check host filesystem** - no traces should exist

Run the application:
```bash
docker-compose down
docker-compose build
docker-compose up
```

Then access:
- Firefox: `http://localhost:5800`
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:5000`
