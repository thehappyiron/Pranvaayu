import React, { useState } from "react";

const RESPIRATORY_CONDITIONS = [
    "Asthma",
    "COPD",
    "Bronchitis",
    "Emphysema",
    "Pulmonary Fibrosis",
    "Sleep Apnea",
    "Tuberculosis",
    "Allergic Rhinitis",
    "Sinusitis",
    "Pneumonia (recurrent)",
];

const font = "'DM Sans', sans-serif";
const fontHeading = "'Syne', sans-serif";

const healthCSS = `
@keyframes hpSlideIn {
  from { opacity: 0; transform: translateY(32px) scale(0.96); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes hpOverlay {
  from { opacity: 0; }
  to   { opacity: 1; }
}
.hp-input:focus { border-color: rgba(74,222,170,0.45) !important; box-shadow: 0 0 20px rgba(74,222,170,0.08) !important; }
.hp-tag { transition: all .2s; }
.hp-tag:hover { border-color: rgba(74,222,170,0.4) !important; background: rgba(74,222,170,0.08) !important; }
.hp-submit:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 8px 32px rgba(74,222,170,0.25) !important; }
.hp-skip:hover { color: rgba(255,255,255,0.7) !important; }
`;

export default function HealthProfile({ onComplete, existingProfile }) {
    const ep = existingProfile || {};
    const [name, setName] = useState(ep.name || "");
    const [age, setAge] = useState(ep.age ? String(ep.age) : "");
    const [gender, setGender] = useState(ep.gender || "");
    const [spo2, setSpo2] = useState(ep.spo2 ? String(ep.spo2) : "");
    const [bpm, setBpm] = useState(ep.bpm ? String(ep.bpm) : "");
    const [conditions, setConditions] = useState(ep.respiratoryConditions || []);
    const [customCondition, setCustomCondition] = useState("");
    const [saving, setSaving] = useState(false);

    const toggleCondition = (c) =>
        setConditions((prev) =>
            prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
        );

    const addCustom = () => {
        const trimmed = customCondition.trim();
        if (trimmed && !conditions.includes(trimmed)) {
            setConditions((prev) => [...prev, trimmed]);
        }
        setCustomCondition("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        const profileData = {
            name: name.trim(),
            age: age ? parseInt(age, 10) : null,
            gender: gender || null,
            spo2: spo2 ? parseFloat(spo2) : null,
            bpm: bpm ? parseInt(bpm, 10) : null,
            respiratoryConditions: conditions,
        };
        await onComplete(profileData);
        setSaving(false);
    };

    const handleSkip = () => {
        onComplete(null); // null = skipped
    };

    return (
        <>
            <style>{healthCSS}</style>
            {/* Overlay */}
            <div
                style={{
                    position: "fixed", inset: 0, zIndex: 10000,
                    background: "rgba(5,8,16,0.85)",
                    backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    animation: "hpOverlay .3s ease",
                }}
            >
                {/* Card */}
                <div
                    style={{
                        position: "relative",
                        width: 460, maxWidth: "94vw", maxHeight: "90vh",
                        overflowY: "auto",
                        background: "rgba(10,14,26,0.95)",
                        border: "1px solid rgba(255,255,255,0.08)",
                        borderRadius: 24, padding: "36px 32px 28px",
                        boxShadow: "0 32px 100px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.06)",
                        animation: "hpSlideIn .4s ease",
                    }}
                >
                    {/* Close X */}
                    <button
                        onClick={handleSkip}
                        title="Skip for now"
                        style={{
                            position: "absolute", top: 16, right: 16,
                            background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.10)",
                            borderRadius: 10, width: 32, height: 32,
                            display: "flex", alignItems: "center", justifyContent: "center",
                            cursor: "pointer", color: "rgba(255,255,255,0.4)",
                            transition: "all .2s",
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.12)"; e.currentTarget.style.color = "#fff"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; e.currentTarget.style.color = "rgba(255,255,255,0.4)"; }}
                    >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                    </button>

                    {/* Header */}
                    <div style={{ textAlign: "center", marginBottom: 24 }}>
                        <div style={{ fontSize: 40, marginBottom: 6 }}>🫁</div>
                        <h2 style={{ fontFamily: fontHeading, fontWeight: 700, fontSize: 22, color: "#fff", margin: "0 0 4px" }}>
                            Health Profile
                        </h2>
                        <p style={{ fontFamily: font, fontSize: 13, color: "rgba(255,255,255,0.45)", margin: 0 }}>
                            Help us personalize your air quality alerts & AI advice
                        </p>
                    </div>

                    <form onSubmit={handleSubmit}>
                        {/* Name */}
                        <label style={{ fontFamily: font, fontSize: 13, color: "rgba(255,255,255,0.95)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6, display: "block", fontWeight: 700 }}>
                            Full Name
                        </label>
                        <input
                            className="hp-input"
                            type="text" placeholder="e.g. Prasanna Lohe" value={name}
                            onChange={(e) => setName(e.target.value)}
                            style={{
                                width: "100%", boxSizing: "border-box",
                                background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.10)",
                                borderRadius: 12, padding: "12px 14px",
                                fontFamily: font, fontSize: 14, color: "#fff", outline: "none",
                                marginBottom: 16, transition: "border-color .25s, box-shadow .25s",
                            }}
                        />

                        {/* Age + Gender */}
                        <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
                            <div style={{ flex: 1 }}>
                                <label style={{ fontFamily: font, fontSize: 13, color: "rgba(255,255,255,0.95)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6, display: "block", fontWeight: 700 }}>
                                    Age
                                </label>
                                <input
                                    className="hp-input"
                                    type="number" placeholder="25" min="1" max="120" value={age}
                                    onChange={(e) => setAge(e.target.value)}
                                    style={{
                                        width: "100%", boxSizing: "border-box",
                                        background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.10)",
                                        borderRadius: 12, padding: "12px 14px",
                                        fontFamily: font, fontSize: 14, color: "#fff", outline: "none",
                                        transition: "border-color .25s, box-shadow .25s",
                                    }}
                                />
                            </div>
                            <div style={{ flex: 1 }}>
                                <label style={{ fontFamily: font, fontSize: 13, color: "rgba(255,255,255,0.95)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6, display: "block", fontWeight: 700 }}>
                                    Gender
                                </label>
                                <select
                                    className="hp-input"
                                    value={gender} onChange={(e) => setGender(e.target.value)}
                                    style={{
                                        width: "100%", boxSizing: "border-box",
                                        background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.10)",
                                        borderRadius: 12, padding: "12px 14px",
                                        fontFamily: font, fontSize: 14, color: gender ? "#fff" : "rgba(255,255,255,0.4)",
                                        outline: "none", cursor: "pointer", appearance: "none",
                                        transition: "border-color .25s, box-shadow .25s",
                                    }}
                                >
                                    <option value="" style={{ background: "#0a0f1a" }}>Select</option>
                                    <option value="male" style={{ background: "#0a0f1a" }}>Male</option>
                                    <option value="female" style={{ background: "#0a0f1a" }}>Female</option>
                                    <option value="other" style={{ background: "#0a0f1a" }}>Other</option>
                                    <option value="prefer-not-to-say" style={{ background: "#0a0f1a" }}>Prefer not to say</option>
                                </select>
                            </div>
                        </div>

                        {/* SpO2 + BPM */}
                        <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
                            <div style={{ flex: 1 }}>
                                <label style={{ fontFamily: font, fontSize: 13, color: "rgba(255,255,255,0.95)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6, display: "block", fontWeight: 700 }}>
                                    SpO₂ (%)
                                </label>
                                <input
                                    className="hp-input"
                                    type="number" placeholder="98" min="60" max="100" step="0.1" value={spo2}
                                    onChange={(e) => setSpo2(e.target.value)}
                                    style={{
                                        width: "100%", boxSizing: "border-box",
                                        background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.10)",
                                        borderRadius: 12, padding: "12px 14px",
                                        fontFamily: font, fontSize: 14, color: "#fff", outline: "none",
                                        transition: "border-color .25s, box-shadow .25s",
                                    }}
                                />
                            </div>
                            <div style={{ flex: 1 }}>
                                <label style={{ fontFamily: font, fontSize: 13, color: "rgba(255,255,255,0.95)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6, display: "block", fontWeight: 700 }}>
                                    Heart Rate (BPM)
                                </label>
                                <input
                                    className="hp-input"
                                    type="number" placeholder="72" min="30" max="220" value={bpm}
                                    onChange={(e) => setBpm(e.target.value)}
                                    style={{
                                        width: "100%", boxSizing: "border-box",
                                        background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.10)",
                                        borderRadius: 12, padding: "12px 14px",
                                        fontFamily: font, fontSize: 14, color: "#fff", outline: "none",
                                        transition: "border-color .25s, box-shadow .25s",
                                    }}
                                />
                            </div>
                        </div>

                        {/* Respiratory Conditions */}
                        <label style={{ fontFamily: font, fontSize: 13, color: "rgba(255,255,255,0.95)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10, display: "block", fontWeight: 700 }}>
                            Respiratory Conditions (select all that apply)
                        </label>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                            {RESPIRATORY_CONDITIONS.map((c) => (
                                <button
                                    key={c} type="button" className="hp-tag"
                                    onClick={() => toggleCondition(c)}
                                    style={{
                                        padding: "7px 14px", borderRadius: 20,
                                        border: conditions.includes(c) ? "1px solid rgba(74,222,170,0.5)" : "1px solid rgba(255,255,255,0.12)",
                                        background: conditions.includes(c) ? "rgba(74,222,170,0.15)" : "rgba(255,255,255,0.04)",
                                        color: conditions.includes(c) ? "#4ADEAA" : "rgba(255,255,255,0.6)",
                                        fontFamily: font, fontSize: 12, fontWeight: conditions.includes(c) ? 600 : 400,
                                        cursor: "pointer",
                                    }}
                                >
                                    {conditions.includes(c) ? "✓ " : ""}{c}
                                </button>
                            ))}
                        </div>

                        {/* Custom condition */}
                        <div style={{ display: "flex", gap: 8, marginBottom: 24 }}>
                            <input
                                className="hp-input"
                                type="text" placeholder="Other condition…" value={customCondition}
                                onChange={(e) => setCustomCondition(e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }}
                                style={{
                                    flex: 1, boxSizing: "border-box",
                                    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.10)",
                                    borderRadius: 12, padding: "10px 14px",
                                    fontFamily: font, fontSize: 13, color: "#fff", outline: "none",
                                    transition: "border-color .25s, box-shadow .25s",
                                }}
                            />
                            <button
                                type="button" onClick={addCustom}
                                disabled={!customCondition.trim()}
                                style={{
                                    padding: "10px 16px", borderRadius: 12, border: "none",
                                    background: customCondition.trim() ? "rgba(74,222,170,0.2)" : "rgba(255,255,255,0.04)",
                                    color: customCondition.trim() ? "#4ADEAA" : "rgba(255,255,255,0.3)",
                                    fontFamily: font, fontSize: 13, fontWeight: 600, cursor: customCondition.trim() ? "pointer" : "default",
                                }}
                            >
                                + Add
                            </button>
                        </div>

                        {/* Submit */}
                        <button
                            type="submit" disabled={saving}
                            className="hp-submit"
                            style={{
                                width: "100%", padding: "14px", borderRadius: 14, border: "none",
                                background: saving ? "rgba(74,222,170,0.3)" : "linear-gradient(135deg, #4ADEAA 0%, #60A5FA 100%)",
                                color: "#0a0f1a", fontFamily: font, fontWeight: 700, fontSize: 15,
                                cursor: saving ? "default" : "pointer",
                                transition: "transform .15s, box-shadow .25s",
                                marginBottom: 10,
                            }}
                        >
                            {saving ? "Saving…" : "Save Health Profile"}
                        </button>

                        {/* Skip text */}
                        <button
                            type="button" onClick={handleSkip}
                            className="hp-skip"
                            style={{
                                width: "100%", padding: "10px", borderRadius: 12, border: "none",
                                background: "transparent",
                                color: "rgba(255,255,255,0.35)", fontFamily: font, fontSize: 13,
                                cursor: "pointer", transition: "color .2s",
                            }}
                        >
                            Skip for now →
                        </button>
                    </form>
                </div>
            </div>
        </>
    );
}
