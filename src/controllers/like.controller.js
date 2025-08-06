import { Like } from "../models/like.model.js";
import { asyncHandler } from "../utils/async-handler.js"
import { ApiError } from "../utils/api-error.js"
import { ApiResponse } from "../utils/api-response.js"
import { Post } from "../models/post.model.js";
import mongoose from "mongoose";

const createLike = asyncHandler(async (req, res) => {
    const { postId } = req.body
    const userId = req.user?._id

    if (!postId || !userId) throw new ApiError(400, "Invalid request")

    const prevLike = await Like.findOne({ likedByUser: userId, postId: postId })

    if (prevLike) throw new ApiError(402, "User already liked")

    await Like.create({
        postId: postId,
        likedByUser: userId
    })

    const likeCounts = await Like.aggregate([
        {
            $match: {
                postId: new mongoose.Types.ObjectId(postId)
            },
        },
        {
            $count: "totalCount"
        }
    ])

    await Post.findByIdAndUpdate(postId,
        {
            $set: {
                totalLikes: likeCounts[0]?.totalCount || 0
            }
        },
        {
            new: true
        }
    )

    return res.status(200)
        .json(new ApiResponse(200, {}, "Like added successfully"))
})

const removeLike = asyncHandler(async (req, res) => {
    const { postId } = req.body
    const userId = req.user?._id

    if (!postId || !userId) throw new ApiError(400, "Invalid request")

    const prevLike = await Like.findOne({ likedByUser: userId, postId: postId })

    if (!prevLike) throw new ApiError(402, "User not liked")

    await Like.findByIdAndDelete(prevLike._id)

    const likeCounts = await Like.aggregate([
        {
            $match: {
                postId: new mongoose.Types.ObjectId(postId)
            },
        },
        {
            $count: "totalCount"
        }
    ])

    await Post.findByIdAndUpdate(postId,
        {
            $set: {
                totalLikes: likeCounts[0]?.totalCount
            }
        },
        {
            new: true
        }
    )

    return res.status(200)
        .json(new ApiResponse(200, {}, "Like removed successfully"))
})

const checkLike = asyncHandler(async (req, res) => {
    const { postId } = req?.params
    const userId = req?.user?._id
    if (!postId || !userId) throw new ApiError(400, "Invalid request")

    const prevLiked = await Like.findOne({ likedByUser: userId, postId: postId })

    return res.status(200)
        .json(new ApiResponse(200, { isLiked: prevLiked ? true : false }, "Like fetched successfully"))
})

export {
    createLike,
    removeLike,
    checkLike
}