import React, { useState, useRef, useEffect } from "react";

/* ── Inline SVG icons ── */
const BotIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="11" width="18" height="10" rx="2" /><circle cx="12" cy="5" r="2" />
        <path d="M12 7v4" /><line x1="8" y1="16" x2="8" y2="16" /><line x1="12" y1="16" x2="12" y2="16" /><line x1="16" y1="16" x2="16" y2="16" />
    </svg>
);
const SendIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
);
const CloseIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
);
const MinimizeIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
);

const chatCSS = `
@keyframes chatSlideIn {
  from { opacity: 0; transform: translateY(16px) scale(0.96); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes chatBounce {
  0%,100% { transform: scale(1); }
  50%      { transform: scale(1.12); }
}
@keyframes typingDot {
  0%,80%,100% { opacity: 0.2; transform: scale(0.8); }
  40%          { opacity: 1;   transform: scale(1); }
}
.chat-msg-user   { animation: chatSlideIn .25s ease; }
.chat-msg-bot    { animation: chatSlideIn .25s ease; }
.chat-fab:hover  { transform: scale(1.08); box-shadow: 0 12px 40px rgba(74,222,170,0.4) !important; }
.chat-send:hover { background: rgba(74,222,170,0.35) !important; }
.chat-quick:hover { background: rgba(74,222,170,0.15) !important; border-color: rgba(74,222,170,0.4) !important; }
.chat-scroll::-webkit-scrollbar { width: 4px; }
.chat-scroll::-webkit-scrollbar-track { background: transparent; }
.chat-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.12); border-radius: 4px; }
`;

const QUICK = [
    "Is it safe to go outside now?",
    "What does this AQI mean?",
    "Should I exercise outdoors today?",
    "What causes high PM2.5?",
    "Tips for sensitive groups?",
];

function TypingDots() {
    return (
        <div style={{ display: "flex", gap: 4, alignItems: "center", padding: "4px 2px" }}>
            {[0, 1, 2].map(i => (
                <div key={i} style={{
                    width: 7, height: 7, borderRadius: "50%", background: "#4ADEAA",
                    animation: `typingDot 1.2s ease-in-out ${i * 0.2}s infinite`,
                }} />
            ))}
        </div>
    );
}

function renderMarkdown(text) {
    return text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, '<code style="background:rgba(74,222,170,0.15);padding:1px 5px;border-radius:4px;font-size:12px;font-family:monospace">$1</code>')
        .replace(/^- (.+)$/gm, '<li style="margin-left:14px;margin-bottom:3px">$1</li>')
        .replace(/(<li[^>]*>.*<\/li>)/gs, '<ul style="padding:0;margin:6px 0">$1</ul>')
        .replace(/\n/g, '<br/>');
}

export default function Chatbot({ context }) {
    const [open, setOpen] = useState(false);
    const [messages, setMessages] = useState([
        {
            role: "assistant",
            content: `Hey! 👋 I'm **Pranvaayu Assistant**, your personal air quality expert.\n\nI have real-time access to your current air quality data${context?.city ? ` for **${context.city}**` : ""}. Ask me anything — health advice, what the numbers mean, or if it's safe to go outside!`,
        },
    ]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [showQuick, setShowQuick] = useState(true);
    const scrollRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, loading]);

    useEffect(() => {
        if (open && inputRef.current) inputRef.current.focus();
    }, [open]);

    const sendMessage = async (text) => {
        const content = (text || input).trim();
        if (!content || loading) return;
        setInput("");
        setShowQuick(false);

        const userMsg = { role: "user", content };
        const newMessages = [...messages, userMsg];
        setMessages(newMessages);
        setLoading(true);

        try {
            const res = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    messages: newMessages.map(m => ({ role: m.role, content: m.content })),
                    context,
                }),
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error);
            setMessages(prev => [...prev, { role: "assistant", content: data.reply }]);
        } catch (e) {
            setMessages(prev => [...prev, { role: "assistant", content: "⚠️ Sorry, I couldn't connect to the AI. Please try again." }]);
        }
        setLoading(false);
    };

    const font = "'DM Sans', sans-serif";

    return (
        <>
            <style>{chatCSS}</style>

            {/* ── Floating Action Button ── */}
            <button
                className="chat-fab"
                onClick={() => setOpen(o => !o)}
                title="Ask Pranvaayu"
                style={{
                    position: "fixed", bottom: 28, right: 28, zIndex: 9999,
                    width: 56, height: 56, borderRadius: "50%", border: "none",
                    background: "linear-gradient(135deg, #4ADEAA 0%, #60A5FA 100%)",
                    color: "#0a0f1a", cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    boxShadow: "0 8px 32px rgba(74,222,170,0.3)",
                    transition: "transform .2s, box-shadow .2s",
                    animation: open ? "" : "chatBounce 3s ease-in-out 2s infinite",
                }}
            >
                {open ? <CloseIcon /> : <BotIcon />}
            </button>

            {/* ── Chat Panel ── */}
            {open && (
                <div style={{
                    position: "fixed", bottom: 96, right: 28, zIndex: 9998,
                    width: 380, maxWidth: "calc(100vw - 40px)",
                    height: 560, maxHeight: "calc(100vh - 120px)",
                    display: "flex", flexDirection: "column",
                    background: "rgba(10,14,26,0.92)",
                    backdropFilter: "blur(24px)", WebkitBackdropFilter: "blur(24px)",
                    border: "1px solid rgba(255,255,255,0.10)",
                    borderRadius: 20,
                    boxShadow: "0 24px 80px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.06)",
                    animation: "chatSlideIn .3s ease",
                    overflow: "hidden",
                }}>

                    {/* Header */}
                    <div style={{
                        padding: "14px 18px", borderBottom: "1px solid rgba(255,255,255,0.08)",
                        background: "rgba(255,255,255,0.03)",
                        display: "flex", alignItems: "center", gap: 10, flexShrink: 0,
                    }}>
                        <div style={{
                            width: 36, height: 36, borderRadius: "50%",
                            background: "linear-gradient(135deg, #4ADEAA, #60A5FA)",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            color: "#0a0f1a", flexShrink: 0,
                        }}>
                            <BotIcon />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 14, color: "#fff" }}>
                                Pranvaayu Assistant
                            </div>
                            <div style={{ fontFamily: font, fontSize: 11, color: "#4ADEAA", display: "flex", alignItems: "center", gap: 4 }}>
                                <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#4ADEAA", boxShadow: "0 0 6px #4ADEAA" }} />
                                Active · llama-3.3-70B
                            </div>
                        </div>
                        {context?.city && (
                            <div style={{ fontFamily: font, fontSize: 11, color: "rgba(255,255,255,0.4)", textAlign: "right", flexShrink: 0 }}>
                                📍 {context.city}
                            </div>
                        )}
                        <button onClick={() => setOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "rgba(255,255,255,0.4)", padding: 4, display: "flex" }}>
                            <MinimizeIcon />
                        </button>
                    </div>

                    {/* Context Bar */}
                    {context?.aqi != null && (
                        <div style={{
                            padding: "8px 18px", background: "rgba(74,222,170,0.06)",
                            borderBottom: "1px solid rgba(74,222,170,0.10)",
                            display: "flex", gap: 12, flexShrink: 0, overflowX: "auto",
                        }}>
                            {[
                                { label: "AQI", value: context.aqi },
                                { label: "PM2.5", value: context.pm25 != null ? context.pm25.toFixed(1) + " µg" : "—" },
                                { label: "Temp", value: context.temp != null ? context.temp + "°C" : "—" },
                                { label: "Humidity", value: context.humidity != null ? context.humidity + "%" : "—" },
                            ].map(({ label, value }) => (
                                <div key={label} style={{ textAlign: "center", whiteSpace: "nowrap" }}>
                                    <div style={{ fontFamily: font, fontSize: 10, color: "rgba(255,255,255,0.85)", textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 700 }}>{label}</div>
                                    <div style={{ fontFamily: "'Syne',sans-serif", fontSize: 13, fontWeight: 700, color: "#4ADEAA" }}>{value}</div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Messages */}
                    <div ref={scrollRef} className="chat-scroll" style={{ flex: 1, overflowY: "auto", padding: "14px 14px 8px" }}>
                        {messages.map((msg, i) => (
                            <div key={i} className={msg.role === "user" ? "chat-msg-user" : "chat-msg-bot"}
                                style={{ display: "flex", justifyContent: msg.role === "user" ? "flex-end" : "flex-start", marginBottom: 10 }}>
                                {msg.role === "assistant" && (
                                    <div style={{ width: 24, height: 24, borderRadius: "50%", background: "linear-gradient(135deg,#4ADEAA,#60A5FA)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginRight: 8, marginTop: 2 }}>
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#0a0f1a" strokeWidth="2.5"><circle cx="12" cy="5" r="2" /><path d="M12 7v4" /><rect x="3" y="11" width="18" height="10" rx="2" /></svg>
                                    </div>
                                )}
                                <div style={{
                                    maxWidth: "80%",
                                    padding: msg.role === "user" ? "9px 14px" : "10px 14px",
                                    borderRadius: msg.role === "user" ? "18px 18px 4px 18px" : "4px 18px 18px 18px",
                                    background: msg.role === "user"
                                        ? "linear-gradient(135deg, rgba(74,222,170,0.25), rgba(96,165,250,0.20))"
                                        : "rgba(255,255,255,0.05)",
                                    border: msg.role === "user"
                                        ? "1px solid rgba(74,222,170,0.30)"
                                        : "1px solid rgba(255,255,255,0.07)",
                                    fontFamily: font, fontSize: 13, lineHeight: 1.55,
                                    color: msg.role === "user" ? "#e2ffe8" : "rgba(255,255,255,0.88)",
                                }}>
                                    <span dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.content) }} />
                                </div>
                            </div>
                        ))}
                        {loading && (
                            <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 10 }}>
                                <div style={{ width: 24, height: 24, borderRadius: "50%", background: "linear-gradient(135deg,#4ADEAA,#60A5FA)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginRight: 8, marginTop: 2 }}>
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#0a0f1a" strokeWidth="2.5"><circle cx="12" cy="5" r="2" /><path d="M12 7v4" /><rect x="3" y="11" width="18" height="10" rx="2" /></svg>
                                </div>
                                <div style={{ padding: "10px 16px", borderRadius: "4px 18px 18px 18px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.07)" }}>
                                    <TypingDots />
                                </div>
                            </div>
                        )}

                        {/* Quick questions */}
                        {showQuick && messages.length <= 1 && (
                            <div style={{ marginTop: 8 }}>
                                <div style={{ fontFamily: font, fontSize: 12, color: "rgba(255,255,255,0.85)", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.10em", fontWeight: 700 }}>Quick questions</div>
                                {QUICK.map((q, i) => (
                                    <button key={i} className="chat-quick" onClick={() => sendMessage(q)}
                                        style={{
                                            display: "block", width: "100%", textAlign: "left",
                                            background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.09)",
                                            borderRadius: 10, padding: "8px 12px", marginBottom: 6,
                                            fontFamily: font, fontSize: 12, color: "rgba(255,255,255,0.7)",
                                            cursor: "pointer", transition: "all .2s",
                                        }}>
                                        {q}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Input */}
                    <div style={{ padding: "10px 12px", borderTop: "1px solid rgba(255,255,255,0.07)", flexShrink: 0 }}>
                        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                            <textarea
                                ref={inputRef}
                                value={input}
                                onChange={e => setInput(e.target.value)}
                                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                                placeholder="Ask about AQI, health, or weather..."
                                rows={1}
                                style={{
                                    flex: 1, background: "rgba(255,255,255,0.06)",
                                    border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12,
                                    padding: "10px 14px", fontFamily: font, fontSize: 13,
                                    color: "#fff", outline: "none", resize: "none",
                                    maxHeight: 100, overflowY: "auto",
                                    lineHeight: 1.5,
                                }}
                                onInput={e => { e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 100) + "px"; }}
                            />
                            <button
                                className="chat-send"
                                onClick={() => sendMessage()}
                                disabled={!input.trim() || loading}
                                style={{
                                    width: 40, height: 40, borderRadius: 12, border: "none",
                                    background: input.trim() && !loading ? "rgba(74,222,170,0.25)" : "rgba(255,255,255,0.05)",
                                    color: input.trim() && !loading ? "#4ADEAA" : "rgba(255,255,255,0.25)",
                                    cursor: input.trim() && !loading ? "pointer" : "default",
                                    display: "flex", alignItems: "center", justifyContent: "center",
                                    transition: "all .2s", flexShrink: 0,
                                }}
                            >
                                <SendIcon />
                            </button>
                        </div>
                        <div style={{ fontFamily: font, fontSize: 10, color: "rgba(255,255,255,0.2)", textAlign: "center", marginTop: 6 }}>
                            Press Enter to send · Shift+Enter for new line
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
