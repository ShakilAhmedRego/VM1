export function exportToCSV(rows: Record<string, string>[], filename: string) {
  if (rows.length === 0) return

  const headers = Object.keys(rows[0])
  const csvRows = [headers.join(",")]

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    const vals: string[] = []
    for (let h = 0; h < headers.length; h++) {
      const val = row[headers[h]] || ""
      vals.push('"' + val.replace(/"/g, '""') + '"')
    }
    csvRows.push(vals.join(","))
  }

  const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" })
  const url  = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href     = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
