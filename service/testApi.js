import axios from "axios";

const api = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000",
    headers: {
        "Content-Type": "application/json",
    },
});

export const TestApi = {
    post: async (data = {}) => {
        try {
            const res = await api.post("/test", data);
            console.log(res.data, "jjjj");
            return res.data;
        } catch (error) {
            console.error("API Error:", error);
            throw error;
        }
    },
    exportJson: async (data = {}) => {
        try {
            const res = await api.post("/export-json", data);
            return res.data;
        } catch (error) {
            console.error("Export JSON Error:", error);
            throw error;
        }
    },
    getProgress: async (jobId) => {
        const res = await api.get(`/progress/${jobId}`);
        return res.data;
    },
};