import React, { useEffect, useState } from "react";
import { API_BASE_URL } from "./config";

function App() {
  const [view, setView] = useState("login"); // "login" | "register" | "feed"
  const [token, setToken] = useState(localStorage.getItem("photoshare_token") || "");
  const [user, setUser] = useState(
    localStorage.getItem("photoshare_user")
      ? JSON.parse(localStorage.getItem("photoshare_user"))
      : null
  );

  const [authForm, setAuthForm] = useState({
    username: "",
    email: "",
    password: "",
    emailOrUsername: "",
  });

  const [photos, setPhotos] = useState([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [error, setError] = useState("");

  const [uploadCaption, setUploadCaption] = useState("");
  const [uploadFile, setUploadFile] = useState(null);

  const [commentsMap, setCommentsMap] = useState({}); // photoId -> comments[]
  const [commentInputs, setCommentInputs] = useState({}); // photoId -> text

  // ha már van token, egyből menjünk a feedre
  useEffect(() => {
    if (token) {
      setView("feed");
      fetchPhotos();
    }
  }, [token]);

  const handleChangeAuth = (field, value) => {
    setAuthForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");

    try {
      const res = await fetch(`${API_BASE_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: authForm.username,
          email: authForm.email,
          password: authForm.password,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Sikertelen regisztráció");
      }

      // regisztráció után átmegyünk loginra
      setView("login");
      setAuthForm((prev) => ({ ...prev, emailOrUsername: prev.email, password: "" }));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");

    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailOrUsername: authForm.emailOrUsername,
          password: authForm.password,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Sikertelen bejelentkezés");
      }

      setToken(data.token);
      setUser(data.user);
      localStorage.setItem("photoshare_token", data.token);
      localStorage.setItem("photoshare_user", JSON.stringify(data.user));
      setView("feed");
      fetchPhotos();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLogout = () => {
    setToken("");
    setUser(null);
    localStorage.removeItem("photoshare_token");
    localStorage.removeItem("photoshare_user");
    setView("login");
    setPhotos([]);
  };

  const fetchPhotos = async () => {
    setLoadingPhotos(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE_URL}/photos?page=1&limit=20`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Nem sikerült lekérni a fotókat");
      }
      setPhotos(data.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingPhotos(false);
    }
  };

  const handleUploadPhoto = async (e) => {
    e.preventDefault();
    if (!uploadFile) {
      setError("Válassz ki egy képet");
      return;
    }
    setError("");

    const formData = new FormData();
    formData.append("image", uploadFile);
    formData.append("caption", uploadCaption);

    try {
      const res = await fetch(`${API_BASE_URL}/photos`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Nem sikerült feltölteni a fotót");
      }

      // új fotót tegyük a lista elejére
      setPhotos((prev) => [data, ...prev]);
      setUploadFile(null);
      setUploadCaption("");
      e.target.reset();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLike = async (photoId) => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/photos/${photoId}/like`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Nem sikerült like-olni");
      }

      // csak a likesCount-ot frissítjük (vagy full objektumot is visszakérhetnénk)
      setPhotos((prev) =>
        prev.map((p) =>
          p._id === photoId ? { ...p, likes: updateLikesArray(p.likes, user.id, true) } : p
        )
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUnlike = async (photoId) => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/photos/${photoId}/like`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Nem sikerült levenni a like-ot");
      }

      setPhotos((prev) =>
        prev.map((p) =>
          p._id === photoId ? { ...p, likes: updateLikesArray(p.likes, user.id, false) } : p
        )
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const updateLikesArray = (likesArray, userId, shouldLike) => {
    if (!Array.isArray(likesArray)) return [];
    const alreadyLiked = likesArray.some((id) => id === userId || id?._id === userId);
    if (shouldLike && !alreadyLiked) {
      return [...likesArray, userId];
    }
    if (!shouldLike && alreadyLiked) {
      return likesArray.filter((id) => (id._id || id) !== userId);
    }
    return likesArray;
  };

  const loadComments = async (photoId) => {
    try {
      const res = await fetch(`${API_BASE_URL}/photos/${photoId}/comments`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Nem sikerült lekérni a kommenteket");
      }
      setCommentsMap((prev) => ({ ...prev, [photoId]: data }));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddComment = async (e, photoId) => {
    e.preventDefault();
    if (!token) return;
    const text = commentInputs[photoId] || "";
    if (!text.trim()) return;

    try {
      const res = await fetch(`${API_BASE_URL}/photos/${photoId}/comments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Nem sikerült hozzáadni a kommentet");
      }

      // hozzáfűzzük a komment listához
      setCommentsMap((prev) => ({
        ...prev,
        [photoId]: prev[photoId] ? [...prev[photoId], data] : [data],
      }));
      setCommentInputs((prev) => ({ ...prev, [photoId]: "" }));
    } catch (err) {
      setError(err.message);
    }
  };

  const isPhotoLikedByUser = (photo) => {
    if (!user || !photo.likes) return false;
    return photo.likes.some((id) => id === user.id || id?._id === user.id);
  };

  // ---- UI ----

  return (
    <div className="app">
      <header className="app-header">
        <h1>Photoshare Cloud</h1>
        {user && (
          <div className="user-info">
            <span>Bejelentkezve: {user.username}</span>
            <button onClick={handleLogout}>Kijelentkezés</button>
          </div>
        )}
      </header>

      <main className="app-main">
        {error && <div className="error-box">{error}</div>}

        {!user && (
          <div className="auth-container">
            <div className="auth-tabs">
              <button
                className={view === "login" ? "tab active" : "tab"}
                onClick={() => setView("login")}
              >
                Bejelentkezés
              </button>
              <button
                className={view === "register" ? "tab active" : "tab"}
                onClick={() => setView("register")}
              >
                Regisztráció
              </button>
            </div>

            {view === "login" && (
              <form className="card" onSubmit={handleLogin}>
                <h2>Bejelentkezés</h2>
                <label>
                  Email vagy felhasználónév
                  <input
                    type="text"
                    value={authForm.emailOrUsername}
                    onChange={(e) => handleChangeAuth("emailOrUsername", e.target.value)}
                    required
                  />
                </label>
                <label>
                  Jelszó
                  <input
                    type="password"
                    value={authForm.password}
                    onChange={(e) => handleChangeAuth("password", e.target.value)}
                    required
                  />
                </label>
                <button type="submit">Belépés</button>
              </form>
            )}

            {view === "register" && (
              <form className="card" onSubmit={handleRegister}>
                <h2>Regisztráció</h2>
                <label>
                  Felhasználónév
                  <input
                    type="text"
                    value={authForm.username}
                    onChange={(e) => handleChangeAuth("username", e.target.value)}
                    required
                  />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    value={authForm.email}
                    onChange={(e) => handleChangeAuth("email", e.target.value)}
                    required
                  />
                </label>
                <label>
                  Jelszó
                  <input
                    type="password"
                    value={authForm.password}
                    onChange={(e) => handleChangeAuth("password", e.target.value)}
                    required
                  />
                </label>
                <button type="submit">Regisztráció</button>
              </form>
            )}
          </div>
        )}

        {user && (
          <div className="feed-layout">
            {/* Feltöltés */}
            <section className="upload-section card">
              <h2>Új fotó feltöltése</h2>
              <form onSubmit={handleUploadPhoto}>
                <label>
                  Képfájl
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setUploadFile(e.target.files[0] || null)}
                    required
                  />
                </label>
                <label>
                  Leírás
                  <input
                    type="text"
                    value={uploadCaption}
                    onChange={(e) => setUploadCaption(e.target.value)}
                    placeholder="Pl. Naplemente a Balatonon…"
                  />
                </label>
                <button type="submit">Feltöltés</button>
              </form>
            </section>

            {/* Feed */}
            <section className="feed-section">
              <div className="feed-header">
                <h2>Legfrissebb fotók</h2>
                <button onClick={fetchPhotos} disabled={loadingPhotos}>
                  {loadingPhotos ? "Frissítés..." : "Frissítés"}
                </button>
              </div>

              {loadingPhotos && <p>Fotók betöltése...</p>}

              <div className="photo-grid">
                {photos.map((photo) => (
                  <article key={photo._id} className="photo-card card">
                    <div className="photo-owner">
                      {photo.owner?.username || "Ismeretlen felhasználó"}
                    </div>
                    <div className="photo-image-wrapper">
                      <img
                        src={
                          photo.url.startsWith("http")
                            ? photo.url
                            : `${API_BASE_URL}${photo.url}`
                        }
                        alt={photo.caption || "Photo"}
                      />
                    </div>
                    <div className="photo-info">
                      {photo.caption && <p className="photo-caption">{photo.caption}</p>}
                      <div className="photo-actions">
                        <button
                          onClick={() =>
                            isPhotoLikedByUser(photo)
                              ? handleUnlike(photo._id)
                              : handleLike(photo._id)
                          }
                        >
                          {isPhotoLikedByUser(photo) ? "💔 Unlike" : "❤️ Like"}
                        </button>
                        <span>
                          Likes:{" "}
                          {Array.isArray(photo.likes) ? photo.likes.length : 0}
                        </span>
                      </div>
                    </div>

                    {/* Kommentek */}
                    <div className="comments-section">
                      <button
                        className="link-button"
                        onClick={() => loadComments(photo._id)}
                      >
                        Kommentek betöltése
                      </button>

                      <ul className="comments-list">
                        {(commentsMap[photo._id] || []).map((c) => (
                          <li key={c._id} className="comment-item">
                            <strong>{c.author?.username || "Anon"}:</strong>{" "}
                            <span>{c.text}</span>
                          </li>
                        ))}
                      </ul>

                      <form
                        className="comment-form"
                        onSubmit={(e) => handleAddComment(e, photo._id)}
                      >
                        <input
                          type="text"
                          placeholder="Írj egy kommentet…"
                          value={commentInputs[photo._id] || ""}
                          onChange={(e) =>
                            setCommentInputs((prev) => ({
                              ...prev,
                              [photo._id]: e.target.value,
                            }))
                          }
                        />
                        <button type="submit">Küldés</button>
                      </form>
                    </div>
                  </article>
                ))}

                {!loadingPhotos && photos.length === 0 && (
                  <p>Még nincsenek fotók. Legyél te az első, aki feltölt!</p>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
