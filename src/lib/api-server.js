import { cookies } from 'next/headers';

const BASE_URL = process.env.NODE_ENV === 'development'
    ? 'http://localhost:8000/api'
    : 'https://app.intercocina.com/api';

const getAuthToken = async () => {
    const cookieStore = await cookies();
    return cookieStore.get('access_token')?.value || '';
};

export const apiServer = async (endpoint, options = {}, withAuth = true) => {
    const token = withAuth ? await getAuthToken() : null;

    const requestOptions = {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            //  'X-API-KEY': process.env.NEXT_PUBLIC_API_KEY,
            'X-API-KEY': 'BUvM$K|+z)XS)kz}cOal2cg{)gJV|H$',
            Accept: 'application/json',
            ...(token && { Authorization: `Bearer ${token}` }),
            ...options.headers,
        },
    };

    // The versioned API uses the user's bearer token without the legacy app key.
    if (endpoint.startsWith('v1/')) {
        delete requestOptions.headers['X-API-KEY'];
    }

    const response = await fetch(`${BASE_URL}/${endpoint}`, requestOptions);

    if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        const error = new Error(`API error: ${response.status}`);
        error.status = response.status;
        error.errors = result?.errors || {};
        throw error;
    }

    return response.status === 204 ? null : response.json();
};
