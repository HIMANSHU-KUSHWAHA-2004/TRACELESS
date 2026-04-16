# Mini OS Demo

This project simulates a small operating system in the browser using:

- `frontend/`: React desktop-style UI on `http://localhost:3000`
- `backend/`: Flask API on `http://localhost:5000`
- Docker Firefox + noVNC on `http://localhost:5800`
- a shared downloads folder mounted between Docker and the host

The React app shows a simple desktop screen with:

- a Browser icon
- a File Manager icon
- a taskbar
- closable and minimizable windows

When the user opens `Browser`, React calls Flask `POST /start-session`, gets back the Firefox noVNC URL, and shows it inside a window.

When the user downloads a file inside Firefox, it is saved into the container downloads folder, which is mounted to the host `./downloads` folder. Flask reads that folder and the React File Manager updates automatically by polling the backend.

## Folder Structure

```text
frontend/
backend/
browser/
```

## Run the Docker Firefox Container

If you already have a Firefox + noVNC container running on port `5800`, keep using it.

Example:

```bash
docker run -d --name firefox -p 5800:5800 -v ${PWD}/downloads:/config/downloads jlesage/firefox
```

Test it in the browser:

```text
http://localhost:5800
```

## Run the Flask Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Backend URL:

```text
http://localhost:5000
```

## Run the React Frontend

```bash
cd frontend
npm install
npm start
```

Frontend URL:

```text
http://localhost:3000
```

## Backend API

### `POST /start-session`

Returns:

```json
{
  "message": "Firefox session is ready",
  "url": "http://localhost:5800"
}
```

### `POST /end-session`

Optional endpoint that tries to stop the Docker container named `firefox`.

### `GET /files`

Returns the current contents of the shared downloads folder.

Example:

```json
{
  "files": [
    {
      "name": "report.pdf",
      "size": 84512,
      "modified": "2026-04-10T18:15:30.000000",
      "downloadUrl": "/files/report.pdf/download"
    }
  ]
}
```

### `DELETE /files/<filename>`

Deletes a downloaded file from the shared folder.

## Virtual File System

The File Manager shows the live downloads folder and displays:

- file name
- file size
- last modified time
- a simple file-type badge
- download and delete actions

The React app polls Flask every few seconds so new downloads appear automatically.

## How the Demo Works

1. Open `http://localhost:3000`
2. Click the `Browser` icon
3. React calls Flask
4. Flask returns `http://localhost:5800`
5. The Browser window displays the Firefox container
6. Download a file in Firefox
7. Click `File Manager` or wait a few seconds
8. The downloaded file appears in the VFS automatically
