import type { Task, TaskInput, TaskUpdateInput } from '../types'
import { apiRequest } from './client'

/**
 * Tasks data access.
 *
 * Talks to the real backend `/api/tasks` endpoints (Owner-protected). Every
 * request carries the Firebase ID token as a Bearer header via `apiRequest`,
 * mirroring `lib/api/breedings.ts`.
 */

export interface TaskApi {
  list(): Promise<Task[]>
  create(input: TaskInput): Promise<Task>
  update(id: string, patch: TaskUpdateInput): Promise<Task>
  complete(id: string): Promise<Task>
  reopen(id: string): Promise<Task>
  remove(id: string): Promise<void>
}

export const taskApi: TaskApi = {
  async list() {
    const res = await apiRequest<{ tasks: Task[] }>('/api/tasks')
    return res.tasks
  },
  async create(input) {
    const res = await apiRequest<{ task: Task }>('/api/tasks', {
      method: 'POST',
      body: input,
    })
    return res.task
  },
  async update(id, patch) {
    const res = await apiRequest<{ task: Task }>(`/api/tasks/${id}`, {
      method: 'PATCH',
      body: patch,
    })
    return res.task
  },
  async complete(id) {
    const res = await apiRequest<{ task: Task }>(`/api/tasks/${id}/complete`, {
      method: 'POST',
    })
    return res.task
  },
  async reopen(id) {
    const res = await apiRequest<{ task: Task }>(`/api/tasks/${id}/reopen`, {
      method: 'POST',
    })
    return res.task
  },
  async remove(id) {
    await apiRequest<null>(`/api/tasks/${id}`, { method: 'DELETE' })
  },
}
