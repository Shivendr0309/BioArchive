const Blog = require("../models/Blog");
const User = require("../models/User");

const getStats = async (_req, res) => {
  try {
    const [blogStats, totalUsers] = await Promise.all([
      Blog.aggregate([
        { $match: { status: "published" } },
        {
          $group: {
            _id: null,
            totalBlogs: { $sum: 1 },
            totalLikes: {
              $sum: {
                $size: { $ifNull: ["$likes", []] },
              },
            },
            totalViews: { $sum: { $ifNull: ["$views", 0] } },
          },
        },
      ]),
      User.countDocuments(),
    ]);

    const stats = blogStats[0] || {
      totalBlogs: 0,
      totalLikes: 0,
      totalViews: 0,
    };

    return res.status(200).json({
      success: true,
      data: {
        totalBlogs: stats.totalBlogs,
        totalUsers,
        totalLikes: stats.totalLikes,
        totalViews: stats.totalViews,
      },
    });
  } catch (error) {
    console.error("Get stats failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

module.exports = { getStats };
