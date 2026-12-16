const Blog = require("../models/Blog");
const cloudinary = require("../config/cloudinary");
const fs = require("fs-extra");

const removeTempUpload = async (file) => {
  if (file?.path) {
    await fs.remove(file.path).catch((error) => {
      console.error("Temporary upload cleanup failed:", error.message);
    });
  }
};

const destroyCloudinaryImage = async (publicId) => {
  if (!publicId) return;

  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
  } catch (error) {
    // A cleanup failure should not undo a successful database operation.
    console.error("Cloudinary image cleanup failed:", error.message);
  }
};

// Validate and normalize blog fields before writing to the database.
const validateBlogPayload = (body, { partial = false } = {}) => {
  const data = {};

  for (const field of ["title", "content", "category"]) {
    if (partial && body[field] === undefined) continue;

    if (typeof body[field] !== "string" || !body[field].trim()) {
      return { error: `${field} must be a non-empty string` };
    }

    data[field] = body[field].trim();
  }

  if (data.title && data.title.length > 200) {
    return { error: "Title cannot exceed 200 characters" };
  }
  if (data.content && data.content.length > 100000) {
    return { error: "Content cannot exceed 100,000 characters" };
  }
  if (data.category && data.category.length > 80) {
    return { error: "Category cannot exceed 80 characters" };
  }

  if (!partial || body.status !== undefined) {
    const status = body.status ?? "published";
    if (!["draft", "published"].includes(status)) {
      return { error: "Status must be either draft or published" };
    }
    data.status = status;
  }

  if (!partial || body.tags !== undefined) {
    let tags = body.tags ?? [];
    if (typeof tags === "string") {
      try {
        tags = JSON.parse(tags);
      } catch {
        return { error: "Tags must be a valid JSON array" };
      }
    }

    if (!Array.isArray(tags) || tags.length > 10) {
      return { error: "Tags must be an array containing no more than 10 items" };
    }
    if (tags.some((tag) => typeof tag !== "string" || !tag.trim() || tag.trim().length > 40)) {
      return { error: "Each tag must be a non-empty string of at most 40 characters" };
    }
    data.tags = [...new Set(tags.map((tag) => tag.trim()))];
  }

  return { data };
};
// ==========================
// Create Blog
// ==========================
const createBlog = async (req, res) => {
  let uploadedImagePublicId;

  try {
    const validation = validateBlogPayload(req.body);
    if (validation.error) {
      await removeTempUpload(req.file);
      return res.status(400).json({ success: false, message: validation.error });
    }

    const { title, content, category, status, tags } = validation.data;
    let imageUrl = "";
    let imagePublicId = "";

    if (req.file) {
      const result = await cloudinary.uploader.upload(req.file.path, {
        folder: "BioArchive/Blogs",
        resource_type: "image",
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
      });

      imageUrl = result.secure_url;
      imagePublicId = result.public_id;
      uploadedImagePublicId = result.public_id;
    }

    const blog = await Blog.create({
      title,
      content,
      category,
      status,
      tags,
      image: imageUrl,
      imagePublicId,
      author: req.user._id,
    });

    // The database record now owns this asset; do not remove it if a later
    // response-population step fails.
    uploadedImagePublicId = undefined;
    await blog.populate("author", "name email avatar");

    res.status(201).json({
      success: true,
      message: "Blog created successfully",
      data: blog,
    });
  } catch (error) {
    console.error(error);
    await destroyCloudinaryImage(uploadedImagePublicId);
    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  } finally {
    await removeTempUpload(req.file);
  }
};
// ==========================
// Get All Blogs
// ==========================
const getAllBlogs = async (req, res) => {
  try {
    // Pagination: accept positive integers and cap page size to protect the database.
    const rawPage = req.query.page ?? "1";
    const rawLimit = req.query.limit ?? "10";

    const isPositiveInteger = (value) =>
      typeof value === "string" && /^[0-9]+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0;

    if (!isPositiveInteger(rawPage) || !isPositiveInteger(rawLimit)) {
      return res.status(400).json({
        success: false,
        message: "Page and limit must be positive integers",
      });
    }

    const page = Number(rawPage);
    const limit = Number(rawLimit);

    if (limit > 50) {
      return res.status(400).json({
        success: false,
        message: "Limit cannot exceed 50",
      });
    }

    const skip = (page - 1) * limit;
    if (!Number.isSafeInteger(skip)) {
      return res.status(400).json({
        success: false,
        message: "Page value is too large",
      });
    }

    // Search: validate input and treat it as literal text, not a user-supplied regex.
    const rawSearch = req.query.search || "";

    if (typeof rawSearch !== "string" || rawSearch.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Search query must be a string with a maximum of 100 characters",
      });
    }

    const search = rawSearch.trim();
    const regexCharacters = ".*+?^${}()|[]" + String.fromCharCode(92);
    const safeSearch = [...search]
      .map((char) => regexCharacters.includes(char) ? String.fromCharCode(92) + char : char)
      .join("");

const searchFilter = {
  status: "published",

  $or: [
    {
      title: {
        $regex: safeSearch,
        $options: "i",
      },
    },
    {
      content: {
        $regex: safeSearch,
        $options: "i",
      },
    },
    {
      tags: {
        $regex: safeSearch,
        $options: "i",
      },
    },
    {
      category: {
        $regex: safeSearch,
        $options: "i",
      },
    },
  ],
};
// ==========================
// Get Latest Blog
// ==========================

    // Sorting
    const sortOption =
      req.query.sort === "oldest"
        ? { createdAt: 1 }
        : { createdAt: -1 };

    // Total count
    const totalBlogs = await Blog.countDocuments(searchFilter);

    // Fetch blogs
    const blogs = await Blog.find(searchFilter)
      .populate("author", "name email")
      .sort(sortOption)
      .skip(skip)
      .limit(limit);

    res.status(200).json({
      success: true,
      page,
      limit,
      totalBlogs,
      totalPages: Math.ceil(totalBlogs / limit),
      data: blogs,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};
const getLatestBlog = async (req, res) => {
  try {
    const blog = await Blog.findOne({
  status: "published",
})
      .populate("author", "name")
      .sort({ createdAt: -1 });

    if (!blog) {
      return res.status(404).json({
        success: false,
        message: "No blogs found",
      });
    }

    res.status(200).json({
      success: true,
      data: blog,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};
// ==========================
// Get Single Blog
// ==========================
const getBlogById = async (req, res) => {
  try {
    // Public visitors can only retrieve published articles.
    const blog = await Blog.findOneAndUpdate(
      { _id: req.params.id, status: "published" },
      { $inc: { views: 1 } },
      { new: true }
    ).populate("author", "name email");

    if (!blog) {
      return res.status(404).json({
        success: false,
        message: "Blog not found",
      });
    }

    res.status(200).json({
      success: true,
      data: blog,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};

// Retrieve a draft or published article belonging to the authenticated user.
const getMyBlogById = async (req, res) => {
  try {
    const blog = await Blog.findOne({
      _id: req.params.id,
      author: req.user._id,
    }).populate("author", "name email");

    if (!blog) {
      return res.status(404).json({
        success: false,
        message: "Blog not found",
      });
    }

    res.status(200).json({
      success: true,
      data: blog,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};

// ==========================
// Update Blog
// ==========================
const updateBlog = async (req, res) => {
  let newlyUploadedPublicId;

  try {
    const blog = await Blog.findById(req.params.id);

    if (!blog) {
      await removeTempUpload(req.file);
      return res.status(404).json({
        success: false,
        message: "Blog not found",
      });
    }

    if (blog.author.toString() !== req.user._id.toString()) {
      await removeTempUpload(req.file);
      return res.status(403).json({
        success: false,
        message: "You are not authorized to update this blog",
      });
    }

    const validation = validateBlogPayload(req.body, { partial: true });
    if (validation.error) {
      await removeTempUpload(req.file);
      return res.status(400).json({ success: false, message: validation.error });
    }

    const previousImagePublicId = blog.imagePublicId;

    if (req.file) {
      const result = await cloudinary.uploader.upload(req.file.path, {
        folder: "BioArchive/Blogs",
        resource_type: "image",
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
      });

      newlyUploadedPublicId = result.public_id;
      validation.data.image = result.secure_url;
      validation.data.imagePublicId = result.public_id;
    }

    Object.assign(blog, validation.data);
    await blog.save();

    // The new asset is now referenced by the saved document.
    newlyUploadedPublicId = undefined;

    // Remove the previous asset only after the database update succeeds.
    if (req.file && previousImagePublicId && previousImagePublicId !== blog.imagePublicId) {
      await destroyCloudinaryImage(previousImagePublicId);
    }

    res.status(200).json({
      success: true,
      message: "Blog updated successfully",
      data: blog,
    });
  } catch (error) {
    console.error(error);
    await destroyCloudinaryImage(newlyUploadedPublicId);

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  } finally {
    await removeTempUpload(req.file);
  }
};
// ==========================
// Delete Blog
// ==========================
const deleteBlog = async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id);

    if (!blog) {
      return res.status(404).json({
        success: false,
        message: "Blog not found",
      });
    }

    if (blog.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this blog",
      });
    }

    const imagePublicId = blog.imagePublicId;
    await blog.deleteOne();

    // Delete the remote image after the database deletion succeeds.
    await destroyCloudinaryImage(imagePublicId);

    res.status(200).json({
      success: true,
      message: "Blog deleted successfully",
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};
// ==========================
// Get My Blogs
// ==========================
const getMyBlogs = async (req, res) => {
  try {
    const blogs = await Blog.find({
      author: req.user._id,
    })
      .populate("author", "name email")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: blogs,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};
// ==========================
// Get Blogs By User ID
// ==========================
const getBlogsByUser = async (req, res) => {
  try {
    // Public author pages must never expose unpublished drafts.
    const blogs = await Blog.find({
      author: req.params.userId,
      status: "published",
    })
      .populate("author", "name email")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: blogs,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};
// ==========================
// Like / Unlike Blog
// ==========================
const toggleLikeBlog = async (req, res) => {
  try {
    const blog = await Blog.findById(req.params.id);

    if (!blog || blog.status !== "published") {
      return res.status(404).json({
        success: false,
        message: "Blog not found",
      });
    }

    const userId = req.user._id.toString();

    const alreadyLiked = blog.likes.some(
      (id) => id.toString() === userId
    );

    if (alreadyLiked) {
      blog.likes = blog.likes.filter(
        (id) => id.toString() !== userId
      );

      await blog.save();

      return res.status(200).json({
        success: true,
        message: "Blog unliked successfully",
        totalLikes: blog.likes.length,
        data: blog,
      });
    }

    blog.likes.push(userId);

    await blog.save();

    return res.status(200).json({
      success: true,
      message: "Blog liked successfully",
      totalLikes: blog.likes.length,
      data: blog,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};

// ==========================
// Get Category Statistics
// ==========================
const getCategoryStats = async (req, res) => {
  try {
    const categories = await Blog.aggregate([
      { $match: { status: "published" } },
      {
        $group: {
          _id: "$category",
          count: { $sum: 1 },
        },
      },
      {
        $sort: {
          count: -1,
        },
      },
    ]);

    res.status(200).json({
      success: true,
      data: categories,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};
// ==========================
// Get Top Authors
// ==========================

const getTopAuthors = async (req, res) => {
  try {
    const authors = await Blog.aggregate([
      { $match: { status: "published" } },
      {
        $group: {
          _id: "$author",
          articles: { $sum: 1 },
          totalViews: { $sum: "$views" },
          totalLikes: {
            $sum: {
              $size: {
                $ifNull: ["$likes", []],
              },
            },
          },
        },
      },
      {
        $sort: {
          totalLikes: -1,
          totalViews: -1,
        },
      },
      {
        $limit: 4,
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user",
        },
      },
      {
        $unwind: "$user",
      },
      {
        $project: {
          userId: "$user._id",
          name: "$user.name",
          avatar: "$user.avatar",
          articles: 1,
          totalViews: 1,
          totalLikes: 1,
        },
      },
    ]);

    res.status(200).json({
      success: true,
      data: authors,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};
module.exports = {
  createBlog,
  getAllBlogs,
  getBlogById,
  getMyBlogById,
  updateBlog,
  deleteBlog,
  toggleLikeBlog,
  getMyBlogs,
  getBlogsByUser,
  getLatestBlog,
  getCategoryStats,
   getTopAuthors,
   
};