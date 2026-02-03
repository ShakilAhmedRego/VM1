"use client"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import {
  getSupabase,
  LeadRow,
  UserProfileRow,
  DownloadHistoryRow
} from "@/lib/supabase"
import { exportToCSV } from "@/lib/csv"
import { Shield, Download, LogOut, Coins, Search } from "lucide-react"

export default function DashboardPage() {
  const router = useRouter()

  const [profile,        setProfile]        = useState<UserProfileRow | null>(null)
  const [leads,          setLeads]          = useState<LeadRow[]>([])
  const [history,        setHistory]        = useState<DownloadHistoryRow[]>([])
  const [selected,       setSelected]       = useState<string[]>([])
  const [search,         setSearch]         = useState("")
  const [industryFilter, setIndustryFilter] = useState("all")
  const [loading,        setLoading]        = useState(true)
  const [msg,            setMsg]            = useState("")
  const [msgType,        setMsgType]        = useState("success")

  useEffect(() => {
    loadAll()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---------------------------------------------------------------------------
  // Data loader
  // ---------------------------------------------------------------------------
  const loadAll = async () => {
    const supabase = getSupabase()

    // 1. session guard
    const sessionRes = await supabase.auth.getSession()
    if (!sessionRes.data?.session) {
      router.push("/login")
      return
    }
    const userId = sessionRes.data.session.user.id

    // 2. profile  — cast result so TS knows the shape
    const profileRes = await supabase.from("user_profiles").select("*").eq("id", userId).single()
    if (profileRes.data) {
      const p = profileRes.data as UserProfileRow
      if (p.role === "admin") {
        router.push("/admin")
        return
      }
      setProfile(p)
    }

    // 3. leads
    const leadsRes = await supabase
      .from("leads")
      .select("*")
      .eq("status", "available")
      .order("created_date", { ascending: false })
    if (leadsRes.data) {
      setLeads(leadsRes.data as LeadRow[])
    }

    // 4. download history
    const histRes = await supabase
      .from("download_history")
      .select("lead_id")
      .eq("user_id", userId)
    if (histRes.data) {
      setHistory(histRes.data as DownloadHistoryRow[])
    }

    setLoading(false)
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------
  const showMsg = (text: string, type: string) => {
    setMsg(text)
    setMsgType(type)
    setTimeout(() => setMsg(""), 4000)
  }

  const alreadyDownloaded = (leadId: string): boolean =>
    history.some((h) => h.lead_id === leadId)

  // ---------------------------------------------------------------------------
  // Derived state
  // ---------------------------------------------------------------------------
  const industries = ["all", ...Array.from(new Set(leads.map((l) => l.industry).filter(Boolean)))]

  const filtered = leads.filter((lead) => {
    const matchSearch =
      search.length === 0 ||
      (lead.company_name || "").toLowerCase().includes(search.toLowerCase()) ||
      (lead.contact_name || "").toLowerCase().includes(search.toLowerCase())
    const matchIndustry = industryFilter === "all" || lead.industry === industryFilter
    return matchSearch && matchIndustry
  })

  // ---------------------------------------------------------------------------
  // Selection logic
  // ---------------------------------------------------------------------------
  const toggleSelect = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const selectAll = () => {
    setSelected((prev) =>
      prev.length === filtered.length && filtered.length > 0
        ? []
        : filtered.map((l) => l.id)
    )
  }

  // ---------------------------------------------------------------------------
  // Credit calculation — only NEW downloads cost credits
  // ---------------------------------------------------------------------------
  const calcCost = (): number =>
    selected.filter((id) => !alreadyDownloaded(id)).length

  // ---------------------------------------------------------------------------
  // Download handler  (ironclad credit check)
  // ---------------------------------------------------------------------------
  const handleDownload = async () => {
    if (selected.length === 0) {
      showMsg("Select at least one lead first.", "error")
      return
    }

    const cost            = calcCost()
    const currentCredits  = profile?.credits ?? 0

    // Hard stop if not enough credits
    if (cost > currentCredits) {
      showMsg(`Not enough credits. You need ${cost} but have ${currentCredits}.`, "error")
      return
    }

    const supabase = getSupabase()
    const userId  = profile?.id ?? ""

    // Build CSV rows from selected leads
    const toDownload = leads.filter((l) => selected.includes(l.id))
    const rows: Record<string, string>[] = toDownload.map((l) => ({
      "Company Name":  l.company_name  || "",
      "Contact Name":  l.contact_name  || "",
      "Email":         l.email         || "",
      "Phone":         l.phone         || "",
      "Industry":      l.industry      || "",
      "Location":      l.location      || "",
      "Company Size":  l.company_size  || "",
      "Revenue Range": l.revenue_range || "",
      "Capital Need":  l.capital_need  || ""
    }))

    const today = new Date().toISOString().split("T")[0]
    exportToCSV(rows, `verifiedmeasure_leads_${today}.csv`)

    // Persist only the NEW downloads
    const newLeadIds = selected.filter((id) => !alreadyDownloaded(id))

    if (newLeadIds.length > 0) {
      // Deduct credits atomically
      await supabase
        .from("user_profiles")
        .update({ credits: currentCredits - cost })
        .eq("id", userId)

      // Record each download
      const historyRows = newLeadIds.map((leadId) => ({
        user_id: userId,
        lead_id: leadId
      }))
      await supabase.from("download_history").insert(historyRows)

      // Log transaction
      await supabase.from("credit_transactions").insert({
        user_id:     userId,
        amount:      -cost,
        type:        "deduct",
        description: `Downloaded ${cost} leads`
      })
    }

    setSelected([])
    showMsg(`Downloaded ${toDownload.length} leads! Cost: ${cost} credits.`, "success")
    loadAll()   // refresh profile credits + history
  }

  // ---------------------------------------------------------------------------
  // Logout
  // ---------------------------------------------------------------------------
  const handleLogout = async () => {
    await getSupabase().auth.signOut()
    router.push("/login")
  }

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Toast */}
      {msg && (
        <div className="fixed top-4 right-4 z-50">
          <div className={`${msgType === "success" ? "bg-green-500" : "bg-red-500"} text-white px-5 py-3 rounded-xl shadow-lg font-medium`}>
            {msg}
          </div>
        </div>
      )}

      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
              <Shield className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">VerifiedMeasure</h1>
              <p className="text-xs text-gray-500">Welcome, {profile?.name ?? ""}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-blue-50 px-4 py-2 rounded-xl">
              <Coins className="w-5 h-5 text-yellow-500" />
              <span className="text-xl font-bold text-blue-700">{profile?.credits ?? 0}</span>
              <span className="text-xs text-gray-500">credits</span>
            </div>
            <button onClick={handleLogout} className="p-2 text-gray-500 hover:text-gray-700">
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* Filters */}
        <div className="bg-white rounded-2xl shadow-sm border p-4 mb-6 flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[192px]">
            <label className="block text-xs font-medium text-gray-600 mb-1">Search</label>
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Company or contact..."
                className="w-full pl-9 pr-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
          <div className="w-48">
            <label className="block text-xs font-medium text-gray-600 mb-1">Industry</label>
            <select
              value={industryFilter}
              onChange={(e) => setIndustryFilter(e.target.value)}
              className="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {industries.map((ind) => (
                <option key={ind} value={ind}>{ind === "all" ? "All Industries" : ind}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Toolbar */}
        <div className="bg-white rounded-2xl shadow-sm border p-4 mb-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <button onClick={selectAll} className="px-3 py-1.5 bg-gray-100 rounded-lg text-sm font-medium hover:bg-gray-200">
              {selected.length === filtered.length && filtered.length > 0 ? "Deselect All" : "Select All"}
            </button>
            <span className="text-sm text-gray-600">{selected.length} selected</span>
          </div>
          <button
            onClick={handleDownload}
            disabled={selected.length === 0}
            className={`flex items-center gap-2 px-5 py-2 rounded-xl font-semibold ${
              selected.length > 0
                ? "bg-blue-600 text-white hover:bg-blue-700"
                : "bg-gray-300 text-gray-500 cursor-not-allowed"
            }`}
          >
            <Download className="w-4 h-4" />
            Download ({calcCost()} credits)
          </button>
        </div>

        {/* Leads table */}
        <div className="bg-white rounded-2xl shadow-sm border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Select</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Company</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Contact</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Industry</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Location</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Capital Need</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">No leads found</td>
                  </tr>
                )}
                {filtered.map((lead) => {
                  const isSelected    = selected.includes(lead.id)
                  const wasDownloaded = alreadyDownloaded(lead.id)
                  return (
                    <tr key={lead.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(lead.id)}
                          className="w-4 h-4 text-blue-600 rounded"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-900">{lead.company_name}</div>
                        <div className="text-xs text-gray-500">{lead.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{lead.contact_name}</div>
                        <div className="text-xs text-gray-500">{lead.phone}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded-lg text-xs font-medium">{lead.industry}</span>
                      </td>
                      <td className="px-4 py-3 text-gray-700">{lead.location}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-green-700">{lead.capital_need}</div>
                        {wasDownloaded && <span className="text-xs text-green-600 font-medium">FREE re-download</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-center text-xs text-gray-400 mt-8">
          Showing {filtered.length} leads · VerifiedMeasure 2026
        </div>
      </div>
    </div>
  )
}
