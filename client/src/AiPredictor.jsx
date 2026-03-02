import React, { useState, useRef, useEffect } from "react";

/* ── Icons ── */
const PredictIcon = () => (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
);
const CloseIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
);

const predictCSS = `
@keyframes predictSlideIn {
  from { opacity: 0; transform: translateY(16px) scale(0.96); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes predictPulse {
  0%,100% { box-shadow: 0 8px 32px rgba(168,85,247,0.3); }
  50%     { box-shadow: 0 8px 40px rgba(168,85,247,0.55); }
}
.predict-fab:hover { transform: scale(1.08); box-shadow: 0 12px 40px rgba(168,85,247,0.5) !important; }
.predict-scroll::-webkit-scrollbar { width: 4px; }
.predict-scroll::-webkit-scrollbar-track { background: transparent; }
.predict-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.12); border-radius: 4px; }
.predict-input:focus { border-color: rgba(168,85,247,0.5) !important; outline: none; }
`;

function renderMarkdown(text) {
    return text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, '<code style="background:rgba(168,85,247,0.15);padding:1px 5px;border-radius:4px;font-size:12px;font-family:monospace">$1</code>')
        .replace(/^- (.+)$/gm, '<li style="margin-left:14px;margin-bottom:3px">$1</li>')
        .replace(/(<li[^>]*>.*<\/li>)/gs, '<ul style="padding:0;margin:6px 0">$1</ul>')
        .replace(/\n/g, '<br/>');
}

export default function AiPredictor({ context }) {
    const [open, setOpen] = useState(false);
    const [spo2, setSpo2] = useState("");
    const [bpm, setBpm] = useState("");
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);
    const scrollRef = useRef(null);

    const font = "'DM Sans', sans-serif";

    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, [result]);

    const handlePredict = async () => {
        if (!spo2 || !bpm) { setError("Please enter both SpO₂ and BPM values."); return; }
        if (spo2 < 50 || spo2 > 100) { setError("SpO₂ must be between 50–100%."); return; }
        if (bpm < 30 || bpm > 250) { setError("BPM must be between 30–250."); return; }
        setError(null);
        setLoading(true);
        setResult(null);

        try {
            const res = await fetch("/api/predict", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    spo2: Number(spo2),
                    bpm: Number(bpm),
                    airData: context?.airData || null,
                    weatherData: {
                        temp: context?.temp,
                        humidity: context?.humidity,
                        wind: context?.wind,
                    },
                    city: context?.city || "Unknown",
                }),
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error);
            setResult(data.prediction);
        } catch (e) {
            setError("⚠️ Could not connect to AI. Please try again.");
        }
        setLoading(false);
    };

    // Auto-filled data pills
    const autoPills = context ? [
        { label: "AQI", value: context.aqi ?? "—" },
        { label: "PM2.5", value: context.airData?.pm2_5 != null ? context.airData.pm2_5.toFixed(1) : "—" },
        { label: "PM10", value: context.airData?.pm10 != null ? context.airData.pm10.toFixed(1) : "—" },
        { label: "NO₂", value: context.airData?.no2 != null ? context.airData.no2.toFixed(1) : "—" },
        { label: "O₃", value: context.airData?.o3 != null ? context.airData.o3.toFixed(1) : "—" },
        { label: "CO", value: context.airData?.co != null ? context.airData.co.toFixed(1) : "—" },
        { label: "SO₂", value: context.airData?.so2 != null ? context.airData.so2.toFixed(1) : "—" },
    ] : [];

    return (
        <>
            <style>{predictCSS}</style>

            {/* ── Floating Action Button — bottom LEFT ── */}
            <button
                className="predict-fab"
                onClick={() => setOpen(o => !o)}
                title="AI Health Predictor"
                style={{
                    position: "fixed", bottom: 28, left: 28, zIndex: 9999,
                    width: 56, height: 56, borderRadius: "50%", border: "none",
                    background: "linear-gradient(135deg, #A855F7 0%, #EC4899 100%)",
                    color: "#fff", cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    boxShadow: "0 8px 32px rgba(168,85,247,0.3)",
                    transition: "transform .2s, box-shadow .2s",
                    animation: open ? "" : "predictPulse 3s ease-in-out 2s infinite",
                }}
            >
                {open ? <CloseIcon /> : <PredictIcon />}
            </button>

            {/* ── Predictor Panel ── */}
            {open && (
                <div style={{
                    position: "fixed", bottom: 96, left: 28, zIndex: 9998,
                    width: 420, maxWidth: "calc(100vw - 40px)",
                    height: 600, maxHeight: "calc(100vh - 120px)",
                    display: "flex", flexDirection: "column",
                    background: "rgba(10,14,26,0.94)",
                    backdropFilter: "blur(24px)", WebkitBackdropFilter: "blur(24px)",
                    border: "1px solid rgba(168,85,247,0.20)",
                    borderRadius: 20,
                    boxShadow: "0 24px 80px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.06)",
                    animation: "predictSlideIn .3s ease",
                    overflow: "hidden",
                }}>

                    {/* Header */}
                    <div style={{
                        padding: "14px 18px", borderBottom: "1px solid rgba(168,85,247,0.15)",
                        background: "rgba(168,85,247,0.06)",
                        display: "flex", alignItems: "center", gap: 10, flexShrink: 0,
                    }}>
                        <div style={{
                            width: 36, height: 36, borderRadius: "50%",
                            background: "linear-gradient(135deg, #A855F7, #EC4899)",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            color: "#fff", flexShrink: 0,
                        }}>
                            <PredictIcon />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 14, color: "#fff" }}>
                                AI Health Predictor
                            </div>
                            <div style={{ fontFamily: font, fontSize: 11, color: "#A855F7", display: "flex", alignItems: "center", gap: 4 }}>
                                <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#C084FC", boxShadow: "0 0 8px #C084FC" }} />
                                <span style={{ fontWeight: 700, letterSpacing: "0.05em" }}>Respiratory Risk Analysis</span>
                            </div>
                        </div>
                        {context?.city && (
                            <div style={{ fontFamily: font, fontSize: 11, color: "rgba(255,255,255,0.4)", textAlign: "right", flexShrink: 0 }}>
                                📍 {context.city}
                            </div>
                        )}
                        <button onClick={() => setOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "rgba(255,255,255,0.4)", padding: 4, display: "flex" }}>
                            <CloseIcon />
                        </button>
                    </div>

                    {/* Scrollable content */}
                    <div ref={scrollRef} className="predict-scroll" style={{ flex: 1, overflowY: "auto", padding: "16px 18px" }}>

                        {/* Auto-filled env data */}
                        <div style={{ fontFamily: font, fontSize: 12, textTransform: "uppercase", letterSpacing: "0.1em", color: "rgba(255,255,255,0.9)", marginBottom: 8, fontWeight: 700 }}>
                            Auto-filled from live data
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 18 }}>
                            {autoPills.map(p => (
                                <div key={p.label} style={{
                                    padding: "4px 10px", borderRadius: 8,
                                    background: "rgba(168,85,247,0.08)",
                                    border: "1px solid rgba(168,85,247,0.15)",
                                    fontFamily: font, fontSize: 11,
                                }}>
                                    <span style={{ color: "rgba(255,255,255,0.45)" }}>{p.label} </span>
                                    <span style={{ color: "#A855F7", fontWeight: 600 }}>{p.value}</span>
                                </div>
                            ))}
                        </div>

                        {/* User input fields */}
                        <div style={{ fontFamily: font, fontSize: 12, textTransform: "uppercase", letterSpacing: "0.1em", color: "rgba(255,255,255,0.9)", marginBottom: 10, fontWeight: 700 }}>
                            Enter your vitals
                        </div>
                        <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
                            <div style={{ flex: 1 }}>
                                <label style={{ fontFamily: font, fontSize: 12, color: "rgba(255,255,255,0.6)", display: "block", marginBottom: 6 }}>
                                    🫀 SpO₂ (Blood Oxygen %)
                                </label>
                                <input
                                    className="predict-input"
                                    type="number" min="50" max="100" step="1"
                                    placeholder="e.g. 97"
                                    value={spo2} onChange={e => setSpo2(e.target.value)}
                                    style={{
                                        width: "100%", padding: "10px 14px", borderRadius: 10,
                                        background: "rgba(255,255,255,0.06)",
                                        border: "1px solid rgba(255,255,255,0.12)",
                                        fontFamily: font, fontSize: 14, fontWeight: 600,
                                        color: "#fff", outline: "none", boxSizing: "border-box",
                                    }}
                                />
                            </div>
                            <div style={{ flex: 1 }}>
                                <label style={{ fontFamily: font, fontSize: 12, color: "rgba(255,255,255,0.6)", display: "block", marginBottom: 6 }}>
                                    💓 BPM (Heart Rate)
                                </label>
                                <input
                                    className="predict-input"
                                    type="number" min="30" max="250" step="1"
                                    placeholder="e.g. 72"
                                    value={bpm} onChange={e => setBpm(e.target.value)}
                                    style={{
                                        width: "100%", padding: "10px 14px", borderRadius: 10,
                                        background: "rgba(255,255,255,0.06)",
                                        border: "1px solid rgba(255,255,255,0.12)",
                                        fontFamily: font, fontSize: 14, fontWeight: 600,
                                        color: "#fff", outline: "none", boxSizing: "border-box",
                                    }}
                                />
                            </div>
                        </div>

                        {/* Error */}
                        {error && (
                            <div style={{
                                padding: "8px 12px", borderRadius: 10, marginBottom: 12,
                                background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.25)",
                                fontFamily: font, fontSize: 12, color: "#EF4444",
                            }}>
                                {error}
                            </div>
                        )}

                        {/* Analyze button */}
                        <button
                            onClick={handlePredict}
                            disabled={loading}
                            style={{
                                width: "100%", padding: "12px", borderRadius: 12, border: "none",
                                background: loading
                                    ? "rgba(168,85,247,0.15)"
                                    : "linear-gradient(135deg, rgba(168,85,247,0.35), rgba(236,72,153,0.30))",
                                color: loading ? "rgba(255,255,255,0.4)" : "#fff",
                                fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 14,
                                cursor: loading ? "wait" : "pointer",
                                transition: "all .2s", marginBottom: 16,
                                letterSpacing: "0.04em",
                            }}
                        >
                            {loading ? "🔬 Analyzing..." : "🩺 Analyze My Health Risk"}
                        </button>

                        {/* Loading animation */}
                        {loading && (
                            <div style={{ textAlign: "center", padding: "20px 0" }}>
                                <div style={{ display: "inline-flex", gap: 6 }}>
                                    {[0, 1, 2, 3].map(i => (
                                        <div key={i} style={{
                                            width: 8, height: 8, borderRadius: "50%", background: "#A855F7",
                                            animation: `typingDot 1.2s ease-in-out ${i * 0.15}s infinite`,
                                        }} />
                                    ))}
                                </div>
                                <div style={{ fontFamily: font, fontSize: 12, color: "rgba(255,255,255,0.35)", marginTop: 8 }}>
                                    Running deep respiratory analysis...
                                </div>
                            </div>
                        )}

                        {/* Result */}
                        {result && (
                            <div style={{
                                padding: "16px 18px", borderRadius: 14,
                                background: "rgba(168,85,247,0.06)",
                                border: "1px solid rgba(168,85,247,0.15)",
                                animation: "predictSlideIn .3s ease",
                            }}>
                                <div style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: 14, color: "#D8B4FE", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                                    🔬 AI Analysis Result
                                </div>
                                <div style={{
                                    fontFamily: font, fontSize: 13, lineHeight: 1.65,
                                    color: "rgba(255,255,255,0.88)",
                                }}>
                                    <span dangerouslySetInnerHTML={{ __html: renderMarkdown(result) }} />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div style={{
                        padding: "10px 18px", borderTop: "1px solid rgba(168,85,247,0.10)",
                        fontFamily: font, fontSize: 10, color: "rgba(255,255,255,0.2)",
                        textAlign: "center", flexShrink: 0,
                    }}>
                        ⚠️ AI analysis only — not a medical diagnosis. Consult a doctor for clinical advice.
                    </div>
                </div>
            )}
        </>
    );
}
