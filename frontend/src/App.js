import { useEffect, useState } from "react";

const API_BASE_URL = "http://localhost:5000";

const POLL_INTERVAL_MS = 3000;

function formatSize(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value) {
  return new Date(value).toLocaleString();
}

function getFileTypeLabel(fileName) {
  const extension = fileName.split(".").pop()?.toLowerCase() || "";

  if (["png", "jpg", "jpeg", "gif", "webp"].includes(extension)) {
    return "IMG";
  }

  if (["pdf"].includes(extension)) {
    return "PDF";
  }

  if (["zip", "rar", "7z"].includes(extension)) {
    return "ZIP";
  }

  return "FILE";
}

function Window({
  title,
  isOpen,
  isMinimized,
  onClose,
  onMinimize,
  children,
  className = ""
}) {
  if (!isOpen || isMinimized) {
    return null;
  }

  return (
    <section className={`window ${className}`.trim()}>
      <div className="window-header">
        <span>{title}</span>
        <div className="window-controls">
          <button type="button" className="control-button" onClick={onMinimize}>
            _
          </button>
          <button type="button" className="control-button close" onClick={onClose}>
            X
          </button>
        </div>
      </div>
      <div className="window-body">{children}</div>
    </section>
  );
}

function FileManager({ files, filesLoading, filesError, onRefresh, onDelete }) {
  return (
    <div className="file-manager">
      <div className="file-manager-toolbar">
        <div>
          <h3>Downloads</h3>
          <p>Files downloaded inside the Firefox container appear here automatically.</p>
        </div>
        <button type="button" className="refresh-button" onClick={onRefresh}>
          Refresh
        </button>
      </div>

      {filesLoading && <div className="files-empty">Checking downloads folder...</div>}
      {filesError && !filesLoading && <div className="files-empty error">{filesError}</div>}

      {!filesLoading && !filesError && files.length === 0 && (
        <div className="files-empty">
          No files yet. Download a file in Firefox and it will show up here.
        </div>
      )}

      {!filesLoading && !filesError && files.length > 0 && (
        <div className="file-list">
          {files.map((file) => (
            <article className="file-row" key={file.name}>
              <div className="file-icon">{getFileTypeLabel(file.name)}</div>
              <div className="file-meta">
                <strong>{file.name}</strong>
                <span>{formatSize(file.size)}</span>
                <span>{formatDate(file.modified)}</span>
              </div>
              <div className="file-actions">
                <a
                  href={`${API_BASE_URL}${file.downloadUrl}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Download
                </a>
                <button type="button" className="delete-button" onClick={() => onDelete(file.name)}>
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function BrowserWindow({ sessionUrl, loading, onLaunch }) {
  return (
    <div className="browser-window">
      <div className="browser-toolbar">
        <button type="button" onClick={onLaunch} disabled={loading}>
          {loading ? "Starting..." : "Start Browser Session"}
        </button>
        <div className="address-bar">
          {sessionUrl || "Click the button to open the Firefox container"}
        </div>
      </div>

      <div className="browser-content">
        {sessionUrl ? (
          <iframe title="Firefox noVNC session" src={sessionUrl} />
        ) : (
          <div className="empty-browser">
            <p>Browser session not started.</p>
            <p>The backend will return `http://localhost:5800` for this demo.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function App() {
  const [sessionUrl, setSessionUrl] = useState("");
  const [status, setStatus] = useState("Workspace ready");
  const [loading, setLoading] = useState(false);
  const [files, setFiles] = useState([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [filesError, setFilesError] = useState("");
  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserMinimized, setBrowserMinimized] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const [filesMinimized, setFilesMinimized] = useState(false);

  const loadFiles = async (showLoader = false) => {
    if (showLoader) {
      setFilesLoading(true);
    }

    try {
      const response = await fetch(`${API_BASE_URL}/files`);

      if (!response.ok) {
        throw new Error("Could not load downloaded files.");
      }

      const data = await response.json();
      setFiles(data.files || []);
      setFilesError("");
    } catch (error) {
      setFilesError(error.message);
    } finally {
      if (showLoader) {
        setFilesLoading(false);
      }
    }
  };

  useEffect(() => {
    loadFiles(true);

    const timer = window.setInterval(() => {
      loadFiles(false);
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, []);

  const launchBrowser = async () => {
    setBrowserOpen(true);
    setBrowserMinimized(false);
    setLoading(true);
    setStatus("Starting isolated browser session...");

    try {
      const response = await fetch(`${API_BASE_URL}/start-session`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        }
      });

      if (!response.ok) {
        throw new Error("Could not start the browser session.");
      }

      const data = await response.json();
      setSessionUrl(data.url);
      setStatus("Browser session started");
    } catch (error) {
      setStatus(error.message);
    } finally {
      setLoading(false);
    }
  };

  const endSession = async () => {
    setLoading(true);
    setStatus("Ending browser session...");

    try {
      const response = await fetch(`${API_BASE_URL}/end-session`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        }
      });

      const data = await response.json();
      setSessionUrl("");
      setStatus(data.message || "Session ended");
    } catch (error) {
      setStatus(error.message);
    } finally {
      setLoading(false);
    }
  };

  const openFiles = () => {
    setFilesOpen(true);
    setFilesMinimized(false);
    loadFiles(true);
    setStatus("File Manager opened");
  };

  const deleteFile = async (fileName) => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/files/${encodeURIComponent(fileName)}`,
        {
          method: "DELETE"
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not delete file.");
      }

      setStatus(data.message);
      loadFiles(false);
    } catch (error) {
      setStatus(error.message);
    }
  };

  const restoreBrowser = () => {
    setBrowserOpen(true);
    setBrowserMinimized(false);
  };

  const restoreFiles = () => {
    setFilesOpen(true);
    setFilesMinimized(false);
  };

  return (
    <div className="desktop">
      <div className="desktop-icons">
        <button
          type="button"
          className="desktop-icon"
          onClick={launchBrowser}
          disabled={loading}
        >
          <span className="icon-tile">WEB</span>
          <span>Browser</span>
        </button>

        <button type="button" className="desktop-icon" onClick={openFiles}>
          <span className="icon-tile folder">DIR</span>
          <span>File Manager</span>
        </button>
      </div>

      <div className="desktop-windows">
        <Window
          title="Secure Browser"
          isOpen={browserOpen}
          isMinimized={browserMinimized}
          onClose={() => setBrowserOpen(false)}
          onMinimize={() => setBrowserMinimized(true)}
          className="browser-shell"
        >
          <BrowserWindow
            sessionUrl={sessionUrl}
            loading={loading}
            onLaunch={launchBrowser}
          />
        </Window>

        <Window
          title="File Manager"
          isOpen={filesOpen}
          isMinimized={filesMinimized}
          onClose={() => setFilesOpen(false)}
          onMinimize={() => setFilesMinimized(true)}
          className="files-shell"
        >
          <FileManager
            files={files}
            filesLoading={filesLoading}
            filesError={filesError}
            onRefresh={() => loadFiles(true)}
            onDelete={deleteFile}
          />
        </Window>
      </div>

      <footer className="taskbar">
        <div className="taskbar-left">
          <span className="start-badge">Mini OS</span>
          <button type="button" className="task-button" onClick={restoreBrowser}>
            Browser
          </button>
          <button type="button" className="task-button" onClick={restoreFiles}>
            Files
          </button>
        </div>

        <div className="taskbar-right">
          <span className="status-text">{status}</span>
          <button type="button" className="end-button" onClick={endSession} disabled={loading}>
            End Session
          </button>
        </div>
      </footer>
    </div>
  );
}

export default App;
