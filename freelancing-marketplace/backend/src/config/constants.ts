import { ApiError } from "../utils/api-error.js";

export const API_PREFIX = '/api/v1';
export const SERVICE_NAME = 'freelancing-marketplace';

export const ACCOUNT_AUTH_CACHE_TTL_SECONDS = 10 * 60;
export const getAccountAuthCacheKey = (
    userId: string,
    role: 'client' | 'freelancer'
): string => {
    return `account-auth:${userId}:${role}`;
};

export const requiredText = (value: string | undefined | string[], fieldName: string): string => {
    if (typeof value !== "string" || !value.trim()) {
        throw new ApiError(400, `${fieldName} is required and must be a non-empty string.`);
    }

    return value.trim();
};

export const requireWebsite = (value: string | undefined): string => {
    const website = requiredText(value, 'Company website');

    try {
        const url = new URL(website);
        if (!['http:', 'https:'].includes(url.protocol)) {
            throw new Error();
        }
    } catch {
        throw new ApiError(400, 'Company website must be a valid URL.');
    }

    return website;
};

export const INITIAL_CONNECTS = 60;
export const PROPOSAL_CONNECTS = 6;
export const CONNECTS_CACHE_TTL_SECONDS = 10 * 60;

export const getConnectsCacheKey = (userId: string): string => {
    return `connects:${userId}:freelancer`;
}

export const CONNECTS_PLANS = {
    20: 300,
    40: 600,
    80: 1200,
} as const;

export type ConnectsPlan = keyof typeof CONNECTS_PLANS;