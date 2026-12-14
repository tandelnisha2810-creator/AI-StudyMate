import { getAuth } from "firebase/auth";

const API_URL =
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000";

async function getToken() {
  const auth = getAuth();

  const user = auth.currentUser;

  if (!user) {
    throw new Error(
      "Please login again. User session not found."
    );
  }

  return user.getIdToken();
}

async function request(
  endpoint,
  options = {}
) {
  const token = await getToken();

  const response = await fetch(
    `${API_URL}${endpoint}`,
    {
      ...options,

      headers: {
        "Content-Type":
          "application/json",

        Authorization:
          `Bearer ${token}`,

        ...(options.headers || {}),
      },
    }
  );

  const data =
    await response
      .json()
      .catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.message ||
        `Request failed: ${response.status}`
    );
  }

  return data;
}

export const getStudyTasks = () =>
  request("/api/study-planner");

export const getStudyStats = () =>
  request(
    "/api/study-planner/stats"
  );

export const createStudyTask = (
  task
) =>
  request(
    "/api/study-planner",
    {
      method: "POST",
      body: JSON.stringify(task),
    }
  );

export const updateStudyTask = (
  id,
  task
) =>
  request(
    `/api/study-planner/${id}`,
    {
      method: "PUT",
      body: JSON.stringify(task),
    }
  );

export const completeStudyTask = (
  id
) =>
  request(
    `/api/study-planner/${id}/complete`,
    {
      method: "PATCH",
    }
  );

export const rescheduleStudyTask = (
  id,
  date
) =>
  request(
    `/api/study-planner/${id}/reschedule`,
    {
      method: "PATCH",

      body: JSON.stringify({
        date,
      }),
    }
  );

export const deleteStudyTask = (
  id
) =>
  request(
    `/api/study-planner/${id}`,
    {
      method: "DELETE",
    }
  );

export const generateAIStudyPlan = (
  payload
) =>
  request(
    "/api/study-planner/ai-plan",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );