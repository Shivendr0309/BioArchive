const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_BYTES = 72;

const validatePassword = (password) => {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`;
  }
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return "Password must not exceed 72 bytes";
  }
  return null;
};

const validateEmail = (email) =>
  typeof email === "string" &&
  email.trim().length <= 254 &&
  /^\S+@\S+\.\S+$/.test(email.trim());

const generateToken = (user) =>
  jwt.sign(
    { id: String(user._id), ver: user.tokenVersion ?? 0 },
    process.env.JWT_SECRET,
    { expiresIn: "7d", algorithm: "HS256" }
  );

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  avatar: user.avatar,
});

const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 50) {
      return res.status(400).json({ success: false, message: "Name must be between 2 and 50 characters" });
    }
    if (!validateEmail(email)) {
      return res.status(400).json({ success: false, message: "Please provide a valid email address" });
    }
    const passwordError = validatePassword(password);
    if (passwordError) return res.status(400).json({ success: false, message: passwordError });

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) return res.status(409).json({ success: false, message: "User already exists" });

    const user = await User.create({ name: name.trim(), email: normalizedEmail, password });
    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      token: generateToken(user),
      data: publicUser(user),
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: "User already exists" });
    console.error("Registration failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!validateEmail(email) || typeof password !== "string" || !password || Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
      return res.status(400).json({ success: false, message: "Please provide valid login credentials" });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password");
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token: generateToken(user),
      data: publicUser(user),
    });
  } catch (error) {
    console.error("Login failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

const updateAccount = async (req, res) => {
  try {
    const { currentPassword, name, email } = req.body || {};
    if (typeof currentPassword !== "string" || !currentPassword) {
      return res.status(400).json({ success: false, message: "Current password is required" });
    }
    const user = await User.findById(req.user._id).select("+password");
    if (!user || !(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ success: false, message: "Current password is incorrect" });
    }
    if (name !== undefined) {
      if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 50) {
        return res.status(400).json({ success: false, message: "Name must be between 2 and 50 characters" });
      }
      user.name = name.trim();
    }
    if (email !== undefined) {
      if (!validateEmail(email)) {
        return res.status(400).json({ success: false, message: "Please provide a valid email address" });
      }
      const normalizedEmail = email.trim().toLowerCase();
      const existing = await User.findOne({ email: normalizedEmail, _id: { $ne: user._id } });
      if (existing) return res.status(409).json({ success: false, message: "Email is already in use" });
      user.email = normalizedEmail;
    }
    if (name === undefined && email === undefined) {
      return res.status(400).json({ success: false, message: "Provide a name or email to update" });
    }
    await user.save();
    return res.status(200).json({ success: true, message: "Account updated successfully", data: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: "Email is already in use" });
    console.error("Account update failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== "string" || !currentPassword) {
      return res.status(400).json({ success: false, message: "Current password is required" });
    }
    const passwordError = validatePassword(newPassword);
    if (passwordError) return res.status(400).json({ success: false, message: passwordError });
    const user = await User.findById(req.user._id).select("+password");
    if (!user || !(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ success: false, message: "Current password is incorrect" });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ success: false, message: "New password must be different" });
    }
    user.password = newPassword;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();
    return res.status(200).json({
      success: true,
      message: "Password changed. Please log in again with your new password.",
    });
  } catch (error) {
    console.error("Password change failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// Sends a single-use, 15-minute reset link. Configure RESEND_API_KEY and MAIL_FROM.
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!validateEmail(email)) {
      return res.status(400).json({ success: false, message: "Please provide a valid email address" });
    }
    if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM || !process.env.CLIENT_URL) {
      return res.status(503).json({ success: false, message: "Password reset email is not configured on the server" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    const genericMessage = "If an account exists for that email, a password reset link has been sent.";
    if (!user) return res.status(200).json({ success: true, message: genericMessage });

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    user.passwordResetToken = tokenHash;
    user.passwordResetExpires = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    const clientAppUrl = (process.env.CLIENT_APP_URL || process.env.CLIENT_URL.split(",")[0]).trim().replace(/\/$/, "");
    const resetUrl = `${clientAppUrl}/reset-password?token=${rawToken}`;
    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [user.email],
        subject: "Reset your BioArchive password",
        html: `<div style="font-family:Arial,sans-serif;line-height:1.6"><h2>Password reset</h2><p>We received a request to reset your BioArchive password.</p><p><a href="${resetUrl}" style="display:inline-block;padding:12px 20px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:8px">Reset password</a></p><p>This link expires in 15 minutes and can only be used once. If you did not request this, you can ignore this email.</p></div>`,
      }),
    });

    if (!emailResponse.ok) {
      user.passwordResetToken = undefined;
      user.passwordResetExpires = undefined;
      await user.save();
      console.error("Password reset email failed:", await emailResponse.text());
      return res.status(502).json({ success: false, message: "Unable to send reset email. Please try again later." });
    }

    return res.status(200).json({ success: true, message: genericMessage });
  } catch (error) {
    console.error("Forgot password failed:", error.message);
    return res.status(500).json({ success: false, message: "Unable to process password reset request" });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body || {};
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({ success: false, message: "Reset link is invalid or expired" });
    }
    const passwordError = validatePassword(password);
    if (passwordError) return res.status(400).json({ success: false, message: passwordError });

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const user = await User.findOne({
      passwordResetToken: tokenHash,
      passwordResetExpires: { $gt: new Date() },
    }).select("+passwordResetToken +passwordResetExpires");

    if (!user) {
      return res.status(400).json({ success: false, message: "Reset link is invalid or expired" });
    }

    user.password = password;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password reset successful. Please sign in with your new password.",
    });
  } catch (error) {
    console.error("Password reset failed:", error.message);
    return res.status(500).json({ success: false, message: "Unable to reset password" });
  }
};

module.exports = {
  registerUser,
  loginUser,
  updateAccount,
  changePassword,
  forgotPassword,
  resetPassword,
};
