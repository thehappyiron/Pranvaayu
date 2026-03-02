import React, { useState } from "react";
import { useAuth } from "./AuthContext";
import brandLogo from "./assets/logo.png";

/* ── Inline SVG icons ── */


const GoogleIcon = () => (
    <svg width="18" height="18" viewBox="0 0 48 48">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
);

const AppleIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff">
        <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
    </svg>
);

const MailIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="M22 7l-10 7L2 7" />
    </svg>
);

const LockIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="11" width="18" height="11" rx="2" />
        <path d="M7 11V7a5 5 0 0110 0v4" />
    </svg>
);

const EyeIcon = ({ open }) => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {open ? (
            <>
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
            </>
        ) : (
            <>
                <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" />
                <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
                <line x1="1" y1="1" x2="23" y2="23" />
            </>
        )}
    </svg>
);

const CheckCircle = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4ADEAA"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M9 12l2 2 4-4" />
    </svg>
);

/* ── Shared styles ── */
const font = "'DM Sans', sans-serif";
const fontHeading = "'Syne', sans-serif";

const inputWrapStyle = {
    position: "relative",
    display: "flex",
    alignItems: "center",
    background: "rgba(255,255,255,0.06)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 14,
    padding: "0 14px",
    marginBottom: 14,
    transition: "border-color .25s, box-shadow .25s",
};

const inputStyle = {
    flex: 1,
    padding: "14px 10px",
    background: "transparent",
    border: "none",
    color: "#fff",
    fontSize: 14,
    fontFamily: font,
    outline: "none",
};

const primaryBtn = {
    width: "100%",
    padding: "14px",
    borderRadius: 14,
    border: "none",
    fontFamily: font,
    fontWeight: 700,
    fontSize: 15,
    cursor: "pointer",
    transition: "transform .15s, box-shadow .25s",
    marginBottom: 12,
};

const socialBtn = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    width: "100%",
    padding: "13px",
    borderRadius: 14,
    border: "1px solid rgba(255,255,255,0.12)",
    background: "rgba(255,255,255,0.05)",
    color: "#fff",
    fontFamily: font,
    fontWeight: 600,
    fontSize: 14,
    cursor: "pointer",
    transition: "background .2s, border-color .2s",
    marginBottom: 10,
};

/* ── CSS injected once ── */
const loginCSS = `
@import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:wght@400;500;600;700&display=swap');

@keyframes loginFadeIn {
  from { opacity: 0; transform: translateY(24px) scale(0.97); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes floatOrb {
  0%, 100% { transform: translate(0, 0) scale(1); }
  33%      { transform: translate(30px, -20px) scale(1.08); }
  66%      { transform: translate(-15px, 15px) scale(0.95); }
}
@keyframes pulseRing {
  0%, 100% { box-shadow: 0 0 0 0 rgba(74,222,170,0.3); }
  50%      { box-shadow: 0 0 0 12px rgba(74,222,170,0); }
}
@keyframes shimmer {
  0%   { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}
`;

export default function Login() {
    const { login, signup, loginWithGoogle, loginWithApple, resetPassword } = useAuth();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [name, setName] = useState("");
    const [mode, setMode] = useState("login");       // login | signup | reset
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [showPw, setShowPw] = useState(false);
    const [busy, setBusy] = useState(false);

    const clearMsg = () => { setError(""); setSuccess(""); };

    /* ── Handlers ── */
    const handleSubmit = async (e) => {
        e.preventDefault();
        clearMsg();
        if (!email) return setError("Please enter your email.");
        if (mode === "reset") {
            setBusy(true);
            try {
                await resetPassword(email);
                setSuccess("Password reset link sent! Check your inbox.");
            } catch (err) {
                setError(friendlyError(err.code));
            } finally { setBusy(false); }
            return;
        }
        if (!password) return setError("Please enter your password.");
        if (mode === "signup" && password.length < 6) return setError("Password must be at least 6 characters.");
        if (mode === "signup" && !name) return setError("Please enter your full name.");
        setBusy(true);
        try {
            if (mode === "signup") {
                await signup(email, password);
                // Trigger welcome email (await to ensure it's sent before component unmounts)
                try {
                    await fetch("/api/auth/welcome", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ toEmail: email, userName: name }),
                    });
                } catch (err) {
                    console.error("Welcome email failed:", err);
                }
            } else {
                await login(email, password);
            }
        } catch (err) {
            setError(friendlyError(err.code));
        } finally { setBusy(false); }
    };

    const handleGoogle = async () => {
        clearMsg(); setBusy(true);
        try { await loginWithGoogle(); }
        catch (err) { setError(friendlyError(err.code)); }
        finally { setBusy(false); }
    };

    const handleApple = async () => {
        clearMsg(); setBusy(true);
        try { await loginWithApple(); }
        catch (err) { setError(friendlyError(err.code)); }
        finally { setBusy(false); }
    };

    const switchMode = (m) => { clearMsg(); setMode(m); };

    /* ── Friendly error messages ── */
    function friendlyError(code) {
        const map = {
            "auth/user-not-found": "No account found with this email.",
            "auth/wrong-password": "Incorrect password. Try again.",
            "auth/invalid-credential": "Invalid email or password.",
            "auth/email-already-in-use": "An account with this email already exists.",
            "auth/weak-password": "Password is too weak (min 6 chars).",
            "auth/invalid-email": "Please enter a valid email address.",
            "auth/too-many-requests": "Too many attempts. Please wait a moment.",
            "auth/popup-closed-by-user": "Sign-in popup was closed.",
            "auth/network-request-failed": "Network error. Check your connection or authorized domains.",
            "auth/operation-not-allowed": "This sign-in method is not enabled in Firebase Console.",
            "auth/unauthorized-domain": "Your Vercel domain is not authorized in Firebase Console.",
        };
        return map[code] || `Error: ${code || "Unknown event"}. Please try again.`;
    }

    /* ── Title / subtitle per mode ── */
    const titles = {
        login: { h: "Welcome Back", p: "Sign in to your Pranvaayu dashboard" },
        signup: { h: "Create Account", p: "Start monitoring your air quality" },
        reset: { h: "Reset Password", p: "We'll send a reset link to your email" },
    };

    return (
        <>
            <style>{loginCSS}</style>
            <div style={{
                position: "fixed", inset: 0, display: "flex",
                alignItems: "center", justifyContent: "center",
                background: "linear-gradient(145deg, #070b14 0%, #0f172a 40%, #111d32 100%)",
                overflow: "hidden",
            }}>
                {/* ── Decorative orbs ── */}
                <div style={{
                    position: "absolute", width: 420, height: 420,
                    top: "-10%", left: "-8%", borderRadius: "50%",
                    background: "radial-gradient(circle, rgba(74,222,170,0.12) 0%, transparent 70%)",
                    animation: "floatOrb 18s ease-in-out infinite",
                    pointerEvents: "none",
                }} />
                <div style={{
                    position: "absolute", width: 340, height: 340,
                    bottom: "-5%", right: "-5%", borderRadius: "50%",
                    background: "radial-gradient(circle, rgba(96,165,250,0.10) 0%, transparent 70%)",
                    animation: "floatOrb 22s ease-in-out infinite reverse",
                    pointerEvents: "none",
                }} />
                <div style={{
                    position: "absolute", width: 200, height: 200,
                    top: "60%", left: "55%", borderRadius: "50%",
                    background: "radial-gradient(circle, rgba(167,139,250,0.08) 0%, transparent 70%)",
                    animation: "floatOrb 15s ease-in-out infinite",
                    pointerEvents: "none",
                }} />

                {/* ── Card ── */}
                <div style={{
                    position: "relative", zIndex: 2,
                    background: "rgba(255,255,255,0.04)",
                    backdropFilter: "blur(24px)", WebkitBackdropFilter: "blur(24px)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    borderRadius: 24, padding: "44px 38px 36px",
                    width: 400, maxWidth: "92vw",
                    animation: "loginFadeIn .6s ease-out",
                    boxShadow: "0 24px 80px rgba(0,0,0,0.45)",
                }}>
                    {/* Logo */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 8 }}>
                        <div style={{ animation: "pulseRing 2.5s infinite", borderRadius: "50%", display: "flex" }}>
                            <img src={brandLogo} alt="Pranvaayu" style={{ width: 50, height: "auto" }} />
                        </div>
                        <span style={{ fontFamily: fontHeading, fontWeight: 800, fontSize: 22, color: "#fff", letterSpacing: "0.04em", textTransform: "uppercase" }}>
                            PRANVAAYU
                        </span>
                    </div>

                    {/* Title */}
                    <h2 style={{ fontFamily: fontHeading, fontWeight: 700, fontSize: 26, color: "#fff", textAlign: "center", margin: "16px 0 4px" }}>
                        {titles[mode].h}
                    </h2>
                    <p style={{ fontFamily: font, color: "rgba(255,255,255,0.45)", fontSize: 13, textAlign: "center", marginBottom: 28 }}>
                        {titles[mode].p}
                    </p>

                    {/* Messages */}
                    {error && (
                        <div style={{
                            background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.25)",
                            borderRadius: 12, padding: "10px 14px", marginBottom: 16,
                            display: "flex", alignItems: "center", gap: 8,
                            color: "#EF4444", fontSize: 12, fontFamily: font,
                        }}>
                            <span style={{ fontSize: 15 }}>⚠</span> {error}
                        </div>
                    )}
                    {success && (
                        <div style={{
                            background: "rgba(74,222,170,0.12)", border: "1px solid rgba(74,222,170,0.25)",
                            borderRadius: 12, padding: "10px 14px", marginBottom: 16,
                            display: "flex", alignItems: "center", gap: 8,
                            color: "#4ADEAA", fontSize: 12, fontFamily: font,
                        }}>
                            <CheckCircle /> {success}
                        </div>
                    )}

                    {/* ── Social buttons (not on reset) ── */}
                    {mode !== "reset" && (
                        <>
                            <button onClick={handleGoogle} disabled={busy}
                                style={socialBtn}
                                onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.09)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.22)"; }}
                                onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.05)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.12)"; }}
                            >
                                <GoogleIcon /> Continue with Google
                            </button>

                            <button onClick={handleApple} disabled={busy}
                                style={{ ...socialBtn, background: "rgba(255,255,255,0.08)" }}
                                onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.13)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.22)"; }}
                                onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.12)"; }}
                            >
                                <AppleIcon /> Continue with Apple
                            </button>

                            {/* Divider */}
                            <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "18px 0" }}>
                                <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.10)" }} />
                                <span style={{ fontFamily: font, fontSize: 12, color: "rgba(255,255,255,0.8)", textTransform: "uppercase", letterSpacing: "0.15em", fontWeight: 700 }}>or</span>
                                <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.10)" }} />
                            </div>
                        </>
                    )}

                    {/* ── Form ── */}
                    <form onSubmit={handleSubmit}>
                        {/* Name (only on signup) */}
                        {mode === "signup" && (
                            <div style={inputWrapStyle}
                                onFocus={e => { e.currentTarget.style.borderColor = "rgba(74,222,170,0.45)"; e.currentTarget.style.boxShadow = "0 0 20px rgba(74,222,170,0.08)"; }}
                                onBlur={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.12)"; e.currentTarget.style.boxShadow = "none"; }}
                            >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)"
                                    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: -4 }}>
                                    <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
                                    <circle cx="12" cy="7" r="4" />
                                </svg>
                                <input type="text" placeholder="Full Name" value={name}
                                    onChange={e => setName(e.target.value)}
                                    style={inputStyle} autoComplete="name" />
                            </div>
                        )}

                        {/* Email */}
                        <div style={inputWrapStyle}
                            onFocus={e => { e.currentTarget.style.borderColor = "rgba(74,222,170,0.45)"; e.currentTarget.style.boxShadow = "0 0 20px rgba(74,222,170,0.08)"; }}
                            onBlur={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.12)"; e.currentTarget.style.boxShadow = "none"; }}
                        >
                            <MailIcon />
                            <input type="email" placeholder="Email address" value={email}
                                onChange={e => setEmail(e.target.value)}
                                style={inputStyle} autoComplete="email" />
                        </div>

                        {/* Password (hidden on reset) */}
                        {mode !== "reset" && (
                            <div style={inputWrapStyle}
                                onFocus={e => { e.currentTarget.style.borderColor = "rgba(74,222,170,0.45)"; e.currentTarget.style.boxShadow = "0 0 20px rgba(74,222,170,0.08)"; }}
                                onBlur={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.12)"; e.currentTarget.style.boxShadow = "none"; }}
                            >
                                <LockIcon />
                                <input type={showPw ? "text" : "password"} placeholder="Password" value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    style={inputStyle} autoComplete={mode === "signup" ? "new-password" : "current-password"} />
                                <button type="button" onClick={() => setShowPw(!showPw)}
                                    style={{ background: "none", border: "none", cursor: "pointer", padding: 4, display: "flex" }}>
                                    <EyeIcon open={showPw} />
                                </button>
                            </div>
                        )}

                        {/* Forgot password link */}
                        {mode === "login" && (
                            <div style={{ textAlign: "right", marginBottom: 18, marginTop: -6 }}>
                                <span onClick={() => switchMode("reset")}
                                    style={{ fontFamily: font, fontSize: 12, color: "rgba(74,222,170,0.8)", cursor: "pointer", transition: "color .2s" }}
                                    onMouseEnter={e => e.currentTarget.style.color = "#4ADEAA"}
                                    onMouseLeave={e => e.currentTarget.style.color = "rgba(74,222,170,0.8)"}
                                >Forgot password?</span>
                            </div>
                        )}

                        {/* Submit */}
                        <button type="submit" disabled={busy}
                            style={{
                                ...primaryBtn,
                                background: busy
                                    ? "rgba(74,222,170,0.3)"
                                    : "linear-gradient(135deg, #4ADEAA 0%, #60A5FA 100%)",
                                color: "#0a0f1a",
                                backgroundSize: busy ? "200% 100%" : undefined,
                                animation: busy ? "shimmer 1.5s infinite" : undefined,
                            }}
                            onMouseEnter={e => { if (!busy) { e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.boxShadow = "0 8px 32px rgba(74,222,170,0.25)"; } }}
                            onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "none"; }}
                        >
                            {busy ? "Please wait…" : mode === "login" ? "Sign In" : mode === "signup" ? "Create Account" : "Send Reset Link"}
                        </button>
                    </form>

                    {/* ── Footer links ── */}
                    <p style={{ fontFamily: font, fontSize: 13, color: "rgba(255,255,255,0.40)", textAlign: "center", marginTop: 8 }}>
                        {mode === "login" && (
                            <>Don't have an account?{" "}
                                <span onClick={() => switchMode("signup")}
                                    style={{ color: "#4ADEAA", cursor: "pointer", fontWeight: 600 }}>Sign Up</span>
                            </>
                        )}
                        {mode === "signup" && (
                            <>Already have an account?{" "}
                                <span onClick={() => switchMode("login")}
                                    style={{ color: "#4ADEAA", cursor: "pointer", fontWeight: 600 }}>Sign In</span>
                            </>
                        )}
                        {mode === "reset" && (
                            <>Remember your password?{" "}
                                <span onClick={() => switchMode("login")}
                                    style={{ color: "#4ADEAA", cursor: "pointer", fontWeight: 600 }}>Back to Sign In</span>
                            </>
                        )}
                    </p>
                </div>
            </div>
        </>
    );
}
