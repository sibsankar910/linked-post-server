import { User } from "../models/user.model.js";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-error.js";
import { ApiResponse } from "../utils/api-response.js"
import mongoose from "mongoose";
import jwt from "jsonwebtoken"
import { deleteFromClodinary, uploadOnClodinary } from "../utils/cloudinary-connects.js";
import { Post } from "../models/post.model.js";
import { Follow } from "../models/follow.model.js";


// Register new User
const registerUser = asyncHandler(async (req, res) => {

    const { email, password, userName, fullName, authBy } = req.body

    if (
        [email, userName, fullName].some(f => f?.trim() === "")
    ) {
        throw new ApiError(400, "All fields are required")
    }

    if (authBy === 'email' && !password) throw new ApiError(400, "Password is required")

    const existedUser = await User.findOne({
        $or: [{ userName }, { email }]
    })

    if (existedUser) {
        throw new ApiError(401, "User already exist")
    }

    const user = await User.create({
        fullName,
        userName,
        email,
        password
    })

    const createdUser = await User.findById(user._id).select(       // Removes from db
        "-password -refreshToken"
    )

    if (!createdUser) {
        throw new ApiError(500, "Something went wrong during registration")
    }

    return res.status(200).json(
        new ApiResponse(200, createdUser, "user Registered successfuly")
    )
})

// Generate tokens
const getAccessAndRefreshToken = async (userId) => {
    try {
        const user = await User.findById(userId)
        const accessToken = user.generateAccessToken()
        const refreshToken = user.generateRefreshToken()
        if (!accessToken) throw new ApiError(401, "Token Expired")
        user.refreshToken = refreshToken
        await user.save({ validateBeforeSave: false })
        return { accessToken, refreshToken }
    } catch (error) {
        throw new ApiError(500, "Server Error on generating tokens")
    }
}

// Login user
const loginUser = asyncHandler(async (req, res) => {
    const { email, password, loginId } = req.body
    if (!email) throw new ApiError(400, "email is required")

    const user = await User.findOne({
        email: email
    })
    if (!user) throw new ApiError(403, "User not found");

    if (user.authBy === "email") {
        if (!password) throw new ApiError(400, "Password is required")

        const checkPassword = await user.isPasswordCorrect(password)

        if (!checkPassword) throw new ApiError(402, "Password is incorrect")
    }

    if (user.authBy === "google" && !loginId) throw new ApiError(400, "Google login Id is required")

    const { accessToken, refreshToken } = await getAccessAndRefreshToken(user._id)

    const expiresInDays = parseInt(process.env.LOG_COOKIE_EXPIRY, 10);
    const expiresDate = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
    const cookieOptions = {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        origin: process.env.CORS_ORIGIN,
        path: '/',
        expires: expiresDate

    }
    return (
        res.status(200)
            .cookie('accessToken', accessToken, cookieOptions)
            .cookie('refreshToken', refreshToken, cookieOptions)
            .json(new ApiResponse(200, {}, "User loggedin successfully"))
    )

})

// Logout user
const logoutUser = asyncHandler(async (req, res) => {
    await User.findByIdAndUpdate(req.user?._id,
        {
            $set: {
                refreshToken: undefined
            }
        },
        {
            new: true
        }
    )

    const cookieOptions = {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        origin: process.env.CORS_ORIGIN,
        path: '/'
    }

    return res.status(200)
        .clearCookie('accessToken', cookieOptions)
        .clearCookie('refreshToken', cookieOptions)
        .json(new ApiResponse(200, {}, "User loggedout successfully"))
})

// Check for auth
const checkUserAuthenticated = asyncHandler(async (req, res) => {
    const userId = req?.user?._id

    const isAuthenticated = userId ? true : false

    return res.status(200)
        .json(new ApiResponse(200, { isAuthenticated }, "Authentication checked"))
})

// refresh the token
const refreshAccessToken = asyncHandler(async (req, res) => {
    const incomingRefreshToken = req.cookies.refreshToken || req.body.refreshToken

    if (!incomingRefreshToken) {
        throw new ApiError(400, "Unauthorized Request")
    }

    try {
        const decodedToken = jwt.verify(
            incomingRefreshToken,
            process.env.REFRESH_TOKEN_SECRET
        )

        const user = await User.findById(decodedToken?._id)

        if (!user) {
            throw new ApiError(401, 'Invalid refresh token')
        }

        if (incomingRefreshToken !== user?.refreshToken) {
            throw new ApiError(401, 'Refresh token is expired')
        }

        const expiresInDays = parseInt(process.env.LOG_COOKIE_EXPIRY, 10);
        const expiresDate = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

        const cookieOptions = {
            httpOnly: true,
            secure: true,
            sameSite: 'none',
            origin: process.env.CORS_ORIGIN,
            path: '/',
            expires: expiresDate
        }

        const { accessToken, newRefreshToken } = await getAccessAndRefreshToken(user._id)

        return res.status(200)
            .cookie("accessToken", accessToken, cookieOptions)
            .cookie('refreshToken', newRefreshToken, cookieOptions)
            .json(
                new ApiResponse(
                    200, {}, "Access token refreshed"
                )
            )
    } catch (error) {
        throw new ApiError(401, error?.message || "Invalid refresh token")
    }


})

// Update User
const updateUser = asyncHandler(async (req, res) => {
    const { fullName, userName } = req.body

    await User.findByIdAndUpdate(req.user?._id,
        {
            $set: {
                fullName,
                userName
            }
        },
        {
            new: true
        }
    )

    return res.status(200)
        .json(new ApiResponse(200, {}, "Username updated"))
})

// update avatar
const updateAvatar = asyncHandler(async (req, res) => {
    const avatarFile = req.file?.path

    if (!avatarFile) throw new ApiError(400, "Avatar is required")

    const user = await User.findById(req.user?._id).select('-password -refreshToken')

    const newAvatar = await uploadOnClodinary(avatarFile);

    // removes old avatar from firebase cloud
    if (user?.avatar) {
        await deleteFromClodinary(user?.avatar)
    }

    // updates new Avatar
    user.avatar = newAvatar?.url
    await user.save({ validateBeforeSave: false })

    res.status(200)
        .json(new ApiResponse(200, {}, "Avatar updated successfully"))
})

// Update password
const updatePassword = asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body
    if (!currentPassword || !newPassword) throw new ApiError(400, "All fields are required")
    const user = await User.findById(req.user?._id)

    if (user?.authBy !== "email") throw new ApiError(400, "Only email authenticates can change password")

    // verifies current password
    const verifyCurrentPassword = await user.isPasswordCorrect(currentPassword)
    if (!verifyCurrentPassword) throw new ApiError(402, "Correct password is required")

    // updates new password
    user.password = newPassword
    await user.save({ validateBeforeSave: false })

    return res.status(200)
        .json(new ApiResponse(200, {}, "Password updated"))
})

// fetch users
const getUserByUserName = asyncHandler(async (req, res) => {
    const { userName } = req.params
    if (!userName) throw new ApiError(400, 'Username is required')

    const user = await User.findOne({ userName: userName }).select("-password -refreshToken")
    if (!user) throw new ApiError(402, "User does not exist");
    const postCount = await Post.aggregate([
        {
            $match: {
                creator: new mongoose.Types.ObjectId(user?._id)
            }
        },
        {
            $count: "totalPosts"
        }
    ]);

    const connectionCount = await Follow.aggregate([
        {
            $match: {
                followingTo: new mongoose.Types.ObjectId(user?._id)
            }
        },
        {
            $count: "totalFollows"
        }
    ])

    const userObject = user.toObject();
    userObject['postCount'] = postCount?.length > 0 ? postCount[0]?.totalPosts : 0;
    userObject['connectCount'] = connectionCount?.length > 0 ? connectionCount[0]?.totalFollows : 0;

    return res.status(200)
        .json(new ApiResponse(200, userObject, "User fetched successfully"))
})

const getUserById = asyncHandler(async (req, res) => {
    const { userId } = req.params
    if (!userId) throw new ApiError(400, 'UserId is required')

    const user = await User.findById(userId).select("-password -refreshToken")
    if (!user) throw new ApiError(401, "User does not exist")

    return res.status(200)
        .json(new ApiResponse(200, user, "User fetched successfully"))
})

// Check user name avaibility
const checkUserNameAvaibility = asyncHandler(async (req, res) => {
    const { userName } = req.params;
    function isValidUsername(username) {
        if (typeof username !== 'string') return false;
        const regex = /^[a-zA-Z][a-zA-Z0-9_]{2,14}$/;
        return regex.test(username);
    };

    let isUserNameAvailable = false;
    const availUser = await User.findOne({ userName });
    if (isValidUsername(userName) && !availUser) isUserNameAvailable = true;

    return res.status(200)
        .json(new ApiResponse(200, { isUserNameAvailable }, "Avaibility checked"));
})

const getCurrentUser = asyncHandler(async (req, res) => {
    const userId = req.user?._id
    if (!userId) throw new ApiError(401, 'Un authorised')

    const user = await User.findById(userId).select("-password -refreshToken")
    if (!user) throw new ApiError(401, "User does not exist")

    return res.status(200)
        .json(new ApiResponse(200, user, "User fetched successfully"))
})

export {
    registerUser,
    loginUser,
    logoutUser,
    checkUserAuthenticated,
    refreshAccessToken,
    updateUser,
    updateAvatar,
    updatePassword,
    getUserByUserName,
    getUserById,
    getCurrentUser,
    checkUserNameAvaibility
}