import mongoose from "mongoose";
import { Post } from "../models/post.model.js";
import { SavedPost } from "../models/savedPost.model.js";
import { ApiError } from "../utils/api-error.js";
import { ApiResponse } from "../utils/api-response.js";
import { asyncHandler } from "../utils/async-handler.js";

// create post
export const createPost = asyncHandler(async (req, res) => {
    const { content, tagList } = req.body;
    const userId = req?.user?._id;
    if (!content) throw new ApiError(400, "Content is required");

    // create the post
    const post = await Post.create({
        creator: userId,
        content: content,
        tagList: tagList
    });

    return res.status(200)
        .json(new ApiResponse(200, post, "Post created"));
});

// update post
export const updatePost = asyncHandler(async (req, res) => {
    const { postId, content, tagList } = req.body;
    const userId = req?.user?._id;
    if (!content) throw new ApiError(400, "Content is required");

    // create the post
    const post = await Post.findOneAndUpdate({ _id: postId, creator: userId }, {
        content: content,
        tagList: tagList
    }, { new: true });

    if (!post) throw new ApiError(402, "Post not found");

    return res.status(200)
        .json(new ApiResponse(200, post, "Post Updated"));
});

// delete post
export const removePost = asyncHandler(async (req, res) => {
    const { postId } = req.body;
    const userId = req?.user?._id;
    if (!content) throw new ApiError(400, "Content is required");

    // create the post
    const post = await Post.findOneAndDelete({ _id: postId, creator: userId });

    return res.status(200)
        .json(new ApiResponse(200, {}, "Post Removed"));
});

// save posts
export const savePost = asyncHandler(async (req, res) => {
    const userId = req?.user?._id;
    const { postId } = req.params;

    const post = await Post.findById(postId);
    if (!post) throw new ApiError(400, "post not found");

    // check for is saved
    const savedPost = await SavedPost.findOne({ postId, savedBy: userId });
    if (savedPost) throw new ApiError(402, "Post already saved");

    await SavedPost.create({
        postId,
        savedBy: userId
    });

    return res.status(200)
        .json(new ApiResponse(200, {}, "Post saved"));
});

// remove save
export const removeSave = asyncHandler(async (req, res) => {
    const userId = req?.user?._id;
    const { postId } = req.params;

    const savedPost = await SavedPost.findOne({ postId, savedBy: userId });
    if (!savedPost) throw new ApiError(400, "Post not saved");

    await SavedPost.findOneAndDelete({ postId, savedBy: userId });

    return res.status(200)
        .json(new ApiResponse(200, {}, "Save removed"))
});

// fetch saved post list
export const getSavedpostList = asyncHandler(async (req, res) => {
    const userId = req?.user?._id;

    const savedPostList = await SavedPost.aggregate([
        {
            $match: {
                savedBy: new mongoose.Types.ObjectId(userId),
            },
        },
        {
            $lookup: {
                from: "posts",
                let: { pid: "$postId" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $eq: ["$_id", "$$pid"],
                            },
                        },
                    },
                    {
                        $lookup: {
                            from: "users",
                            localField: "creator",
                            foreignField: "_id",
                            as: "postCreator",
                        },
                    },
                    {
                        $lookup: {
                            from: "likes",
                            let: { postId: "$_id" },
                            pipeline: [
                                {
                                    $match: {
                                        $expr: {
                                            $and: [
                                                { $eq: ["$postId", "$$postId"] },
                                                { $eq: ["$likedByUser", new mongoose.Types.ObjectId(userId)] },
                                            ],
                                        },
                                    },
                                },
                            ],
                            as: "userLiked",
                        },
                    },
                    {
                        $project: {
                            _id: 1,
                            content: 1,
                            totalLikes: 1,
                            tagList: 1,
                            isLiked: { $gt: [{ $size: "$userLiked" }, 0] },
                            creatorUser: {
                                _id: { $arrayElemAt: ["$postCreator._id", 0] },
                                fullName: { $arrayElemAt: ["$postCreator.fullName", 0] },
                                userName: { $arrayElemAt: ["$postCreator.userName", 0] },
                                avatar: { $arrayElemAt: ["$postCreator.avatar", 0] },
                            },
                            createdAt: 1,
                            updatedAt: 1
                        },
                    },
                ],
                as: "savedPost",
            },
        },
        {
            $sort: {
                createdAt: -1,
            },
        },
        {
            $project: {
                _id: { $arrayElemAt: ["$savedPost._id", 0] },
                content: { $arrayElemAt: ["$savedPost.content", 0] },
                totalLikes: { $arrayElemAt: ["$savedPost.totalLikes", 0] },
                tagList: { $arrayElemAt: ["$savedPost.tagList", 0] },
                isLiked: { $arrayElemAt: ["$savedPost.isLiked", 0] },
                isSaved: true,
                postCreator: { $arrayElemAt: ["$savedPost.creatorUser", 0] },
                createdAt: { $arrayElemAt: ["$savedPost.createdAt", 0] },
                updatedAt: { $arrayElemAt: ["$savedPost.updatedAt", 0] },
            },
        },
    ]);



    return res.status(200)
        .json(new ApiResponse(200, savedPostList, "List fetched"));

});

export const getPost = asyncHandler(async (req, res) => {
    const { postId } = req.params;

    const post = await Post.findById(postId);

    return res.status(200)
        .json(new ApiResponse(200, post, "Post fetched"));
});

// post
export const getPostList = asyncHandler(async (req, res) => {
    const { userId } = req.body;
    const userObjectId = (userId && userId !== 'null' && userId !== 'undefined') ? new mongoose.Types.ObjectId(userId) : null;
    const pipeline = [
        {
            $match: {
                uploadStatus: "public"
            }
        },
        {
            $lookup: {
                from: "users",
                localField: "creator",
                foreignField: "_id",
                as: "postCreator"
            }
        },
    ];

    // Only include like/saved lookups if userObjectId is provided
    if (userObjectId) {
        pipeline.push(
            {
                $lookup: {
                    from: "likes",
                    let: { pid: "$_id" },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $and: [
                                        { $eq: ["$postId", "$$pid"] },
                                        { $eq: ["$likedByUser", userObjectId] }
                                    ]
                                }
                            }
                        }
                    ],
                    as: "likedPost"
                }
            },
            {
                $lookup: {
                    from: "savedposts",
                    let: { pid: "$_id" },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $and: [
                                        { $eq: ["$postId", "$$pid"] },
                                        { $eq: ["$savedBy", userObjectId] }
                                    ]
                                }
                            }
                        }
                    ],
                    as: "savedPost"
                }
            },
            {
                $addFields: {
                    isLiked: { $gt: [{ $size: "$likedPost" }, 0] },
                    isSaved: { $gt: [{ $size: "$savedPost" }, 0] }
                }
            }
        );
    } else {
        // Default values if no userId
        pipeline.push({
            $addFields: {
                isLiked: false,
                isSaved: false
            }
        });
    }

    // Final projection
    pipeline.push({
        $project: {
            _id: 1,
            content: 1,
            totalLikes: 1,
            tagList: 1,
            creator: 1,
            postCreator: {
                _id: { $arrayElemAt: ["$postCreator._id", 0] },
                fullName: { $arrayElemAt: ["$postCreator.fullName", 0] },
                userName: { $arrayElemAt: ["$postCreator.userName", 0] },
                avatar: { $arrayElemAt: ["$postCreator.avatar", 0] }
            },
            isLiked: 1,
            isSaved: 1,
            createdAt: 1,
            updatedAt: 1
        }
    });

    const postList = await Post.aggregate(pipeline);


    return res.status(200)
        .json(new ApiResponse(200, postList, "Post list created"));
})

// get posts created by user
export const getUserPostList = asyncHandler(async (req, res) => {
    const { userId, authUserId } = req.body;
    console.log(req.query);

    const userObjectId = mongoose.Types.ObjectId.isValid(userId) ? new mongoose.Types.ObjectId(userId) : null;
    const authUserObjectId = mongoose.Types.ObjectId.isValid(userId) ? new mongoose.Types.ObjectId(authUserId) : null;

    if (!userObjectId) throw new ApiError(400, "User id is required");

    const pipeline = [
        {
            $match: {
                uploadStatus: "public",
                creator: userObjectId
            }
        },
        {
            $lookup: {
                from: "users",
                localField: "creator",
                foreignField: "_id",
                as: "postCreator"
            }
        }
    ];

    // Add isLiked and isSaved logic only if authUserId exists
    if (authUserObjectId) {
        pipeline.push(
            {
                $lookup: {
                    from: "likes",
                    let: { pid: "$_id" },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $and: [
                                        { $eq: ["$postId", "$$pid"] },
                                        { $eq: ["$likedByUser", authUserObjectId] }
                                    ]
                                }
                            }
                        }
                    ],
                    as: "likedPost"
                }
            },
            {
                $lookup: {
                    from: "savedposts",
                    let: { pid: "$_id" },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $and: [
                                        { $eq: ["$postId", "$$pid"] },
                                        { $eq: ["$savedBy", authUserObjectId] }
                                    ]
                                }
                            }
                        }
                    ],
                    as: "savedPost"
                }
            },
            {
                $addFields: {
                    isLiked: { $gt: [{ $size: "$likedPost" }, 0] },
                    isSaved: { $gt: [{ $size: "$savedPost" }, 0] }
                }
            }
        );
    } else {
        pipeline.push({
            $addFields: {
                isLiked: false,
                isSaved: false
            }
        });
    }

    // Final projection
    pipeline.push({
        $project: {
            _id: 1,
            content: 1,
            totalLikes: 1,
            tagList: 1,
            creator: 1,
            postCreator: {
                _id: { $arrayElemAt: ["$postCreator._id", 0] },
                fullName: { $arrayElemAt: ["$postCreator.fullName", 0] },
                userName: { $arrayElemAt: ["$postCreator.userName", 0] },
                avatar: { $arrayElemAt: ["$postCreator.avatar", 0] }
            },
            isLiked: 1,
            isSaved: 1,
            createdAt: 1,
            updatedAt: 1
        }
    });

    const postList = await Post.aggregate(pipeline);

    return res.status(200)
        .json(new ApiResponse(200, postList, "Post list fetched"));
})