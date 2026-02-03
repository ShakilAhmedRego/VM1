const blockedDomains = [
  "gmail.com",
  "yahoo.com",
  "hotmail.com",
  "outlook.com",
  "aol.com",
  "icloud.com",
  "mail.com",
  "protonmail.com",
  "zoho.com",
  "yandex.com",
  "temp.com",
  "mailinator.com",
  "guerrillamail.com",
  "sharklasers.com",
  "trashmail.com"
]

export function isWorkEmail(email: string): boolean {
  const parts = email.toLowerCase().split("@")
  if (parts.length !== 2) return false
  const domain = parts[1]
  return !blockedDomains.includes(domain)
}
