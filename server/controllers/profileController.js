const Profile = require("../models/Profile");
const User = require("../models/User");
const Blog = require("../models/Blog");
const cloudinary = require("../config/cloudinary");
const fs = require("fs-extra");
// ==========================
// Create Profile
// ==========================

const createProfile = async (req, res) => {
  try {
    const {
      bio,
      github,
      linkedin,
      twitter,
      website,
      avatar,
    } = req.body;

    if (bio !== undefined && (typeof bio !== "string" || bio.trim().length > 500)) {
      return res.status(400).json({ success: false, message: "Bio must be 500 characters or fewer" });
    }
    for (const [field, value] of Object.entries({ github, linkedin, twitter, website })) {
      if (value !== undefined && value !== "" && !isSafeHttpUrl(value)) {
        return res.status(400).json({ success: false, message: `${field} must be a valid HTTP or HTTPS URL` });
      }
    }
    if (avatar !== undefined && avatar !== "" && !isSafeHttpUrl(avatar)) {
      return res.status(400).json({ success: false, message: "Avatar must be a valid HTTP or HTTPS URL" });
    }

    const existingProfile =
      await Profile.findOne({
        user: req.user._id,
      });

    if (existingProfile) {
      return res.status(400).json({
        success: false,
        message: "Profile already exists",
      });
    }

    const profile = await Profile.create({
      user: req.user._id,
      bio,
      github,
      linkedin,
      twitter,
      website,
      avatar,
    });

    res.status(201).json({
      success: true,
      message: "Profile created successfully",
      data: profile,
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
// Get Logged-in User Profile
// ==========================

const getMyProfile = async (req, res) => {
  try {
    let profile =
      await Profile.findOne({
        user: req.user._id,
      }).populate(
        "user",
        "name email avatar"
      );

    // Auto-create profile if missing

    if (!profile) {
      profile = await Profile.create({
        user: req.user._id,
      });

      profile =
        await Profile.findById(
          profile._id
        ).populate(
          "user",
          "name email avatar"
        );
    }

    res.status(200).json({
      success: true,
      data: profile,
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
 // Update Profile
// ==========================

const isSafeHttpUrl = (value) => {
  if (typeof value !== "string" || value.length > 500) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
};

const updateProfile = async (req, res) => {
  const tempFiles = Object.values(req.files || {}).flat();
  const newlyUploadedPublicIds = [];
  let profileSaved = false;

  try {
    const allowedFields = ["bio", "github", "linkedin", "twitter", "website"];
    const profileUpdates = {};

    for (const field of allowedFields) {
      if (req.body?.[field] === undefined) continue;
      const value = req.body[field];
      if (typeof value !== "string") {
        return res.status(400).json({ success: false, message: `${field} must be a string` });
      }
      const trimmed = value.trim();
      const maxLength = field === "bio" ? 500 : 500;
      if (trimmed.length > maxLength) {
        return res.status(400).json({ success: false, message: `${field} must be ${maxLength} characters or fewer` });
      }
      if (["github", "linkedin", "twitter", "website"].includes(field) && trimmed && !isSafeHttpUrl(trimmed)) {
        return res.status(400).json({ success: false, message: `${field} must be a valid HTTP or HTTPS URL` });
      }
      profileUpdates[field] = trimmed;
    }

    let profile = await Profile.findOne({ user: req.user._id });
    if (!profile) profile = await Profile.create({ user: req.user._id });

    const oldAvatarPublicId = profile.avatarPublicId;
    const oldBannerPublicId = profile.bannerPublicId;

    for (const [field, folder] of [["avatar", "BioArchive/Profile/Avatar"], ["banner", "BioArchive/Profile/Banner"]]) {
      const file = req.files?.[field]?.[0];
      if (!file) continue;

      const result = await cloudinary.uploader.upload(file.path, {
        folder,
        resource_type: "image",
      });
      newlyUploadedPublicIds.push(result.public_id);
      profileUpdates[field] = result.secure_url;
      profile[`${field}PublicId`] = result.public_id;
    }

    Object.assign(profile, profileUpdates);
    await profile.save();
    profileSaved = true;

    // Delete previous images only after the new profile data is safely saved.
    for (const publicId of [oldAvatarPublicId, oldBannerPublicId]) {
      if (publicId && !newlyUploadedPublicIds.includes(publicId)) {
        await cloudinary.uploader.destroy(publicId).catch((error) => {
          console.error("Old profile image cleanup failed:", error.message);
        });
      }
    }

    const updatedProfile = await Profile.findById(profile._id).populate("user", "name");
    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: updatedProfile,
    });
  } catch (error) {
    if (!profileSaved) {
      await Promise.all(newlyUploadedPublicIds.map((publicId) =>
        cloudinary.uploader.destroy(publicId).catch((cleanupError) =>
          console.error("New profile image cleanup failed:", cleanupError.message)
        )
      ));
    }
    console.error("Profile update failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  } finally {
    await Promise.all(tempFiles.map((file) =>
      fs.remove(file.path).catch((error) => console.error("Temporary upload cleanup failed:", error.message))
    ));
  }
};

// ==========================
// Get Public Profile
// ==========================

const getPublicProfile = async (req, res) => {
  try {
    const profile = await Profile.findOne({
      user: req.params.userId,
    }).populate(
      "user",
      "name avatar"
    );

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Profile not found",
      });
    }

    res.status(200).json({
      success: true,
      data: profile,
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
// Delete Profile
// ==========================

const deleteProfile = async (req, res) => {
  try {
    const profile =
      await Profile.findOneAndDelete({
        user: req.user._id,
      });

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Profile not found",
      });
    }

    for (const publicId of [profile.avatarPublicId, profile.bannerPublicId]) {
      if (publicId) {
        await cloudinary.uploader.destroy(publicId).catch((error) => {
          console.error("Profile image cleanup failed:", error.message);
        });
      }
    }

    res.status(200).json({
      success: true,
      message: "Profile deleted successfully",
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
// Toggle Bookmark
// ==========================

const toggleBookmark = async (req, res) => {
  try {
    const { blogId } = req.params;
    const blog = await Blog.findOne({ _id: blogId, status: "published" }).select("_id");
    if (!blog) {
      return res.status(404).json({ success: false, message: "Blog not found" });
    }

    const userFilter = { _id: req.user._id };
    let user = await User.findOneAndUpdate(
      { ...userFilter, bookmarks: blog._id },
      { $pull: { bookmarks: blog._id } },
      { new: true }
    );

    if (user) {
      return res.status(200).json({ success: true, message: "Bookmark removed", data: user.bookmarks });
    }

    user = await User.findOneAndUpdate(
      { ...userFilter, bookmarks: { $ne: blog._id } },
      { $addToSet: { bookmarks: blog._id } },
      { new: true }
    );

    if (!user) {
      user = await User.findById(req.user._id);
      if (!user) return res.status(404).json({ success: false, message: "User not found" });
      return res.status(200).json({ success: true, message: "Blog is already bookmarked", data: user.bookmarks });
    }

    return res.status(200).json({ success: true, message: "Blog bookmarked", data: user.bookmarks });
  } catch (error) {
    console.error("Toggle bookmark failed:", error.message);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// ==========================
// Get Bookmarked Blogs
// ==========================

const getBookmarks = async (
  req,
  res
) => {
  try {
    const user = await User.findById(
      req.user._id
    ).populate({
      path: "bookmarks",
      match: { status: "published" },
      populate: {
        path: "author",
        select: "name",
      },
    });

    res.status(200).json({
      success: true,
      data: user.bookmarks,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};

const addToReadingHistory = async (
  req,
  res
) => {
  try {
    const { blogId } = req.params;

    const blog = await Blog.findOne({ _id: blogId, status: "published" });
    if (!blog) return res.status(404).json({ success: false, message: "Blog not found" });

    await User.findByIdAndUpdate(req.user._id, [{
      $set: {
        readingHistory: {
          $slice: [
            {
              $concatArrays: [
                [blog._id],
                {
                  $filter: {
                    input: { $ifNull: ["$readingHistory", []] },
                    as: "historyId",
                    cond: { $ne: ["$historyId", blog._id] },
                  },
                },
              ],
            },
            20,
          ],
        },
      },
    }]);

    res.status(200).json({
      success: true,
      message: "History updated",
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};
const getReadingHistory = async (
  req,
  res
) => {
  try {
    const user = await User.findById(
      req.user._id
    ).populate({
      path: "readingHistory",
      match: { status: "published" },
      populate: {
        path: "author",
        select: "name",
      },
    });

    res.status(200).json({
      success: true,
      data: user.readingHistory,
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
  createProfile,
  getMyProfile,
  updateProfile,
  getPublicProfile,
  deleteProfile,
  toggleBookmark,
  getBookmarks,
  addToReadingHistory,
  getReadingHistory,
};