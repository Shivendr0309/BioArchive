const Comment = require("../models/Comment");
const Blog = require("../models/Blog");

const validateCommentText = (value) =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= 2000;

const addComment = async (req, res) => {
  try {
    const { text } = req.body || {};
    if (!validateCommentText(text)) {
      return res.status(400).json({
        success: false,
        message: "Comment must contain between 1 and 2,000 characters",
      });
    }

    const blog = await Blog.findOne({ _id: req.params.blogId, status: "published" }).select("_id");
    if (!blog) {
      return res.status(404).json({ success: false, message: "Blog not found" });
    }

    const comment = await Comment.create({
      blog: blog._id,
      user: req.user._id,
      text: text.trim(),
    });
    const populatedComment = await Comment.findById(comment._id).populate("user", "name avatar");

    return res.status(201).json({
      success: true,
      message: "Comment added successfully",
      data: populatedComment,
    });
  } catch (error) {
    console.error("Add comment failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

const getCommentsByBlog = async (req, res) => {
  try {
    const blog = await Blog.findOne({ _id: req.params.blogId, status: "published" }).select("_id");
    if (!blog) {
      return res.status(404).json({ success: false, message: "Blog not found" });
    }

    const comments = await Comment.find({ blog: blog._id })
      .populate("user", "name avatar")
      .sort({ createdAt: -1 })
      .limit(200);

    return res.status(200).json({
      success: true,
      count: comments.length,
      data: comments,
    });
  } catch (error) {
    console.error("Get comments failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

const deleteComment = async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.commentId);
    if (!comment) {
      return res.status(404).json({ success: false, message: "Comment not found" });
    }

    if (comment.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "You are not authorized to delete this comment" });
    }

    await comment.deleteOne();
    return res.status(200).json({ success: true, message: "Comment deleted successfully" });
  } catch (error) {
    console.error("Delete comment failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

const updateComment = async (req, res) => {
  try {
    const { text } = req.body || {};
    if (!validateCommentText(text)) {
      return res.status(400).json({
        success: false,
        message: "Comment must contain between 1 and 2,000 characters",
      });
    }

    const comment = await Comment.findById(req.params.commentId);
    if (!comment) {
      return res.status(404).json({ success: false, message: "Comment not found" });
    }

    if (comment.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "You are not authorized to update this comment" });
    }

    const blog = await Blog.findOne({ _id: comment.blog, status: "published" }).select("_id");
    if (!blog) {
      return res.status(404).json({ success: false, message: "Blog not found" });
    }

    comment.text = text.trim();
    await comment.save();
    await comment.populate("user", "name avatar");

    return res.status(200).json({
      success: true,
      message: "Comment updated successfully",
      data: comment,
    });
  } catch (error) {
    console.error("Update comment failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

module.exports = { addComment, getCommentsByBlog, deleteComment, updateComment };
