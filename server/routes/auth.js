const express = require("express");
const nodemailer = require("nodemailer");
const router = express.Router();

/* ── Nodemailer transporter (Shared with weather alerts) ── */
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASS,
  },
});

// POST /api/auth/welcome — send welcome email
router.post("/welcome", async (req, res) => {
  try {
    const { toEmail, userName } = req.body;
    console.log(`📩 Welcome email request received for: ${toEmail} (${userName})`);
    if (!toEmail) return res.status(400).json({ error: "Email is required" });

    const displayName = userName || "Health Enthusiast";

    const mailOptions = {
      from: `"Pranvaayu" <${process.env.GMAIL_USER}>`,
      to: toEmail,
      subject: `Welcome to Pranvaayu, ${displayName}! ✨`,
      html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#070b14;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#ffffff;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#070b14;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" max-width="600" border="0" cellspacing="0" cellpadding="0" style="background-color:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.1);border-radius:24px;overflow:hidden;max-width:600px;">
          
          <!-- Header/Logo -->
          <tr>
            <td align="center" style="padding:40px 40px 20px;">
              <div style="background:linear-gradient(135deg,#4ADEAA,#60A5FA);width:60px;height:60px;border-radius:18px;display:inline-block;margin-bottom:20px;line-height:60px;font-size:30px;">🫁</div>
              <h1 style="font-size:28px;font-weight:800;margin:0;letter-spacing:0.05em;color:#ffffff;text-transform:uppercase;">PRANVAAYU</h1>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding:0 40px 40px;text-align:center;">
              <h2 style="font-size:24px;font-weight:700;margin-bottom:16px;color:#4ADEAA;">Welcome to the family, ${displayName}!</h2>
              <p style="font-size:16px;line-height:1.6;color:rgba(255,255,255,0.7);margin-bottom:30px;">
                Thank you for joining <b>Pranvaayu</b>. You've taken a significant step toward smarter, healthier breathing. Our platform is now ready to provide you with real-time air quality insights, personalized health alerts, and advanced analytics.
              </p>
              
              <!-- Features Grid -->
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom:30px;">
                <tr>
                  <td width="33%" align="center" style="padding:10px;">
                    <div style="font-size:24px;margin-bottom:8px;">📊</div>
                    <div style="font-size:12px;font-weight:600;color:rgba(255,255,255,0.5);">Real-time Stats</div>
                  </td>
                  <td width="33%" align="center" style="padding:10px;">
                    <div style="font-size:24px;margin-bottom:8px;">🚨</div>
                    <div style="font-size:12px;font-weight:600;color:rgba(255,255,255,0.5);">Smart Alerts</div>
                  </td>
                  <td width="33%" align="center" style="padding:10px;">
                    <div style="font-size:24px;margin-bottom:8px;">❤️</div>
                    <div style="font-size:12px;font-weight:600;color:rgba(255,255,255,0.5);">Health Guide</div>
                  </td>
                </tr>
              </table>

              <!-- Call to Action -->
              <a href="${process.env.CLIENT_URL || 'http://localhost:5173'}" style="display:inline-block;padding:16px 32px;background:linear-gradient(135deg,#4ADEAA,#60A5FA);color:#070b14;text-decoration:none;border-radius:14px;font-weight:700;font-size:16px;box-shadow:0 10px 20px rgba(74,222,170,0.2);">Go to Dashboard</a>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:30px 40px;background-color:rgba(0,0,0,0.2);text-align:center;border-top:1px solid rgba(255,255,255,0.05);">
              <p style="font-size:13px;color:rgba(255,255,255,0.4);margin:0;">
                © 2026 Pranvaayu. Monitoring your every breath.<br>
                This is an automated welcome message.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
      `,
    };

    await transporter.sendMail(mailOptions);
    console.log(`✅ Welcome email sent successfully to: ${toEmail}`);
    res.json({ success: true, message: "Welcome email sent" });
  } catch (error) {
    console.error("❌ Error sending welcome email:", error);
    res.status(500).json({ error: "Failed to send welcome email" });
  }
});

module.exports = router;
