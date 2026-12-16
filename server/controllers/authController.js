const jwt = require("jsonwebtoken");
const User = require("../models/User");

const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_BYTES = 72;

const validateCredentials = ({ name, email, password }, requireName = false) => {
  if (requireName) {
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 50) {
      return "Name must be between 2 and 50 characters";
    }
  }

  if (typeof email !== "string" || email.trim().length > 254 || !/^\\S+@\\S+\\.\\S+$/.test(email.trim())) {
    return "Please provide a valid email address";
  }

  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`;
  }

  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return "Password must not exceed 72 bytes";
  }

  return null;
};

/* ----------------------------------
   Generate JWT Token
----------------------------------- */
const generateToken = (id) =>
  jwt.sign({ id: String(id) }, process.env.JWT_SECRET, {
    expiresIn: "7d",
    algorithm: "HS256",
  });

/* ----------------------------------
   Register User
----------------------------------- */
const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    const validationError = validateCredentials({ name, email, password }, true);

    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(409).json({ success: false, message: "User already exists" });
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
    });

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      token: generateToken(user._id),
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "User already exists" });
    }

    console.error("Registration failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

/* ----------------------------------
   Login User
----------------------------------- */
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const validationError = validateCredentials({ email, password });

    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select("+password");

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token: generateToken(user._id),
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
      },
    });
  } catch (error) {
    console.error("Login failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

module.exports = {
  registerUser,
  loginUser,
};
