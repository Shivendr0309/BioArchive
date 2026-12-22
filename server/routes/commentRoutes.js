const express = require("express");

const {
  addComment,
  getCommentsByBlog,
  deleteComment,
  updateComment,
} = require("../controllers/commentController");

const protect = require("../middleware/auth");
const rateLimit = require("express-rate-limit");

const commentLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many comments. Please try again later." },
});

const router = express.Router();

// Add Comment
router.post("/:blogId", protect, commentLimiter, addComment);

// Get All Comments For A Blog
router.get("/:blogId", getCommentsByBlog);
router.put(
  "/:commentId",
  protect,
  updateComment
);
// Delete Comment
router.delete("/:commentId", protect, deleteComment);

module.exports = router;