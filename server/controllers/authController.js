const jwt = require("jsonwebtoken");
const User = require("../models/User");

const MIN_PASSWORD_LENGTH = 6;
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

// Update account identity only after confirming the current password.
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
    return res.status(200).json({
      success: true,
      message: "Account updated successfully",
      data: publicUser(user),
    });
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

module.exports = { registerUser, loginUser, updateAccount, changePassword };
