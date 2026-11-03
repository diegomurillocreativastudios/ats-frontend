import {
  fetchHeaderPagedList,
  type HeaderPagedResult,
} from "@/lib/api/query-paging"

const CANDIDATES_ALL_PATH = "/api/recruiter/candidates/all"

/** Backend QueryLimits:MaxCandidateSearchLength. */
export const CANDIDATE_SEARCH_MAX_LENGTH = 200

function normalizeCandidateSearch(search?: string): string {
  if (typeof search !== "string") return ""
  const trimmed = search.trim()
  if (!trimmed) return ""
  return trimmed.slice(0, CANDIDATE_SEARCH_MAX_LENGTH)
}

export async function listRecruiterCandidatesAll(
  params: {
    page?: number
    pageSize?: number
    search?: string
  } = {}
): Promise<HeaderPagedResult<unknown>> {
  const search = normalizeCandidateSearch(params.search)
  let path = CANDIDATES_ALL_PATH
  if (search) {
    const qs = new URLSearchParams()
    qs.set("search", search)
    path = `${CANDIDATES_ALL_PATH}?${qs.toString()}`
  }
  return fetchHeaderPagedList(path, {
    page: params.page,
    pageSize: params.pageSize,
  })
}
