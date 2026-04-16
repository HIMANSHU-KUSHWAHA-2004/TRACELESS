# Storage Modes Configuration Guide

## Overview

Your application now supports **TWO storage modes**:

### 🔐 Virtual Mode (DEFAULT)
- **Storage**: Container RAM (tmpfs)
- **Persistence**: Auto-deletes on session end
- **Privacy**: No disk traces
- **Speed**: Fast (RAM)
- **Use Case**: Anonymous browsing, sensitive data

### 💾 Local Mode
- **Storage**: Host filesystem (`./downloads`)
- **Persistence**: Permanent (files saved to disk)
- **Privacy**: Files written to host
- **Speed**: Depends on disk
- **Use Case**: Keep downloaded files, persistent storage

---

## How to Switch Modes

### Set Storage Mode in docker-compose.yml

**Option 1: Virtual Mode (Temporary, In-Memory)**
```yaml
backend:
  environment:
    STORAGE_MODE: virtual
```

**Option 2: Local Mode (Persistent Disk)**
```yaml
backend:
  environment:
    STORAGE_MODE: local
```

### Complete Examples

#### Virtual Mode (RAM-based, Auto-delete)
```yaml
services:
  backend:
    environment:
      STORAGE_MODE: virtual              # ← RAM storage
```

**Behavior:**
- Firefox downloads → Container RAM
- Session ends → All files deleted
- Container restart → All files deleted
- No traces on host

---

#### Local Mode (Disk-based, Keep files)
```yaml
services:
  backend:
    volumes:
      - ./downloads:/app/downloads      # ← Must mount host folder
    environment:
      STORAGE_MODE: local               # ← Disk storage
```

**Behavior:**
- Firefox downloads → Host ./downloads folder
- Session ends → Files remain
- Container restart → Files remain
- Accessible from host machine

---

## API Responses by Mode

### GET /storage-info

**Virtual Mode Response:**
```json
{
  "storage_type": "Virtual (In-Memory/tmpfs)",
  "storage_mode": "virtual",
  "location": "Container RAM (tmpfs)",
  "max_size": "1GB (configurable)",
  "persistence": "Cleared on session end or container restart",
  "privacy_note": "Virtual mode: No disk traces"
}
```

**Local Mode Response:**
```json
{
  "storage_type": "Local Disk Storage",
  "storage_mode": "local",
  "location": "Host Disk (./downloads)",
  "max_size": "Unlimited",
  "persistence": "Persistent (files saved)",
  "privacy_note": "Local mode: Files written to disk"
}
```

---

### POST /start-session

**Virtual Mode Response:**
```json
{
  "message": "Firefox session is ready",
  "storage_type": "Virtual (In-Memory/tmpfs)",
  "storage_mode": "virtual",
  "persistence": "session-only (auto-delete)",
  "note": "Downloads stored in Virtual (In-Memory/tmpfs)"
}
```

**Local Mode Response:**
```json
{
  "message": "Firefox session is ready",
  "storage_type": "Local Disk Storage",
  "storage_mode": "local",
  "persistence": "permanent (saved to disk)",
  "note": "Downloads stored in Local Disk Storage"
}
```

---

### POST /end-session

**Virtual Mode Response:**
```json
{
  "message": "Session ended... All virtual downloads cleared from RAM.",
  "storage_mode": "virtual"
}
```

**Local Mode Response:**
```json
{
  "message": "Session ended... Local storage mode: Files kept on disk.",
  "storage_mode": "local"
}
```

---

## Setup Instructions

### Step 1: Choose Your Mode

Edit `docker-compose.yml` and set `STORAGE_MODE`:

```yaml
backend:
  environment:
    STORAGE_MODE: virtual    # or "local"
```

### Step 2: For Local Mode, Ensure Volumes Are Configured

```yaml
volumes:
  - ./downloads:/app/downloads   # Must be present for local mode
```

### Step 3: Rebuild and Run

```bash
docker-compose down
docker-compose build
docker-compose up
```

### Step 4: Verify Storage Mode

```bash
curl http://localhost:5000/storage-info
```

---

## Quick Reference

| Feature | Virtual Mode | Local Mode |
|---------|------------|-----------|
| **Storage Location** | Container RAM | Host Disk |
| **Persists After Session** | ❌ No | ✅ Yes |
| **Auto-Delete** | ✅ Yes | ❌ No |
| **Privacy** | 🔒 High | 📁 Low |
| **Speed** | ⚡ Fast | 🔄 Variable |
| **Disk Space Used** | 🚫 None | 📊 Yes |
| **Max Size** | 1GB (configurable) | Unlimited |
| **Accessible from Host** | ❌ No | ✅ Yes |

---

## Environment Variables

### STORAGE_MODE
- **Values**: `virtual` (default) or `local`
- **Effect**: Determines where downloads are stored
- **Change**: Edit docker-compose.yml and restart containers

### Examples

**Maximum Privacy (Virtual):**
```dockerfile
STORAGE_MODE=virtual
```

**Persistent Downloads (Local):**
```dockerfile
STORAGE_MODE=local
```

---

## Docker Compose Configuration

### Both Modes Configured

```yaml
version: '3.8'

services:
  firefox:
    image: jlesage/firefox
    volumes:
      - firefox_downloads:/config/downloads

  backend:
    environment:
      STORAGE_MODE: virtual          # Switch: virtual or local
    volumes:
      - firefox_downloads:/app/downloads

volumes:
  firefox_downloads:
    driver: local
    driver_opts:
      type: tmpfs
      device: tmpfs
      o: "size=1g"
```

---

## Switching Between Modes

### Virtual → Local

1. Edit `docker-compose.yml`
   ```yaml
   STORAGE_MODE: local
   ```

2. Rebuild containers
   ```bash
   docker-compose down
   docker-compose build
   docker-compose up
   ```

3. Check directory
   ```bash
   ls ./downloads
   ```

### Local → Virtual

1. Edit `docker-compose.yml`
   ```yaml
   STORAGE_MODE: virtual
   ```

2. Rebuild containers
   ```bash
   docker-compose down
   docker-compose build
   docker-compose up
   ```

3. Check storage info
   ```bash
   curl http://localhost:5000/storage-info
   ```

---

## Testing Each Mode

### Test Virtual Mode

```bash
# 1. Set mode
# STORAGE_MODE=virtual

# 2. Start session
curl -X POST http://localhost:5000/start-session

# 3. Download files in Firefox

# 4. List downloads
curl http://localhost:5000/files

# 5. End session (deletes all files)
curl -X POST http://localhost:5000/end-session

# 6. Check - should be empty
curl http://localhost:5000/files
```

### Test Local Mode

```bash
# 1. Set mode
# STORAGE_MODE=local

# 2. Start session
curl -X POST http://localhost:5000/start-session

# 3. Download files in Firefox

# 4. List downloads
curl http://localhost:5000/files

# 5. Check host filesystem
ls ./downloads/
# Files are still there!

# 6. End session (keeps files)
curl -X POST http://localhost:5000/end-session

# 7. Files still exist on disk
ls ./downloads/
```

---

## Troubleshooting

### Issue: Mode not changing
**Solution**: Make sure to rebuild containers:
```bash
docker-compose down
docker-compose build
docker-compose up
```

### Issue: Local mode, but files don't appear
**Solution**: Ensure `./downloads` directory exists and is mounted:
```bash
mkdir -p ./downloads
docker-compose up
```

### Issue: Virtual mode still has old files
**Solution**: Clear the tmpfs volume:
```bash
docker volume rm traceless_firefox_downloads
docker-compose up
```

---

## Summary

✅ **Virtual Mode** = Privacy-focused (temp, auto-delete)  
✅ **Local Mode** = Convenience-focused (persistent)  
✅ **Easy to Switch** = Just change STORAGE_MODE environment variable  
✅ **Works Both Ways** = Same app, different storage backends
