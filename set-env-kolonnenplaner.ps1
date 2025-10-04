# Kolonnenplaner - Environment Variablen setzen
# Dieses Skript bitte als Administrator in PowerShell starten

If (-NOT ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole] "Administrator"))
{
    Write-Error "⚠️ Bitte PowerShell mit Administratorrechten starten (Strg+Shift+Enter)."
    Read-Host "Drücke Enter zum Beenden..."
    Exit 1
}

Write-Output "✅ Starte Einrichtung der Environment-Variablen für Kolonnenplaner ..."

# Supabase (Client)
[System.Environment]::SetEnvironmentVariable("NEXT_PUBLIC_SUPABASE_URL", "https://lrspbmswpzcwrppighvm.supabase.co", "Machine")
[System.Environment]::SetEnvironmentVariable("NEXT_PUBLIC_SUPABASE_ANON_KEY", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxyc3BibXN3cHpjd3JwcGlnaHZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYwNTQ5NDUsImV4cCI6MjA3MTYzMDk0NX0.KOa9DzIoTZDq3xkdjpq0yF4M2czjSqFmslCM0udxp_0", "Machine")

# Supabase (Server)
[System.Environment]::SetEnvironmentVariable("SUPABASE_URL", "https://lrspbmswpzcwrppighvm.supabase.co", "Machine")
[System.Environment]::SetEnvironmentVariable("SUPABASE_SERVICE_ROLE", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxyc3BibXN3cHpjd3JwcGlnaHZtIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1NjA1NDk0NSwiZXhwIjoyMDcxNjMwOTQ1fQ.AeoHOS7abKwcBpOzeQG6Z1XKodnQY0eNyloMeN1qjNE", "Machine")
[System.Environment]::SetEnvironmentVariable("NEXT_PUBLIC_DOCS_BUCKET", "baustellen-docs", "Machine")

# Admin-Login
[System.Environment]::SetEnvironmentVariable("BASIC_AUTH_USER", "Daniel", "Machine")
[System.Environment]::SetEnvironmentVariable("BASIC_AUTH_PASS", "WinterjansensDJ", "Machine")

# Admin-Gate
[System.Environment]::SetEnvironmentVariable("ADMIN_GATE_PIN", "100973", "Machine")
[System.Environment]::SetEnvironmentVariable("ADMIN_GATE_COOKIE_NAME", "admin_gate", "Machine")
[System.Environment]::SetEnvironmentVariable("ADMIN_GATE_SESSION_HOURS", "8", "Machine")

# Dev-Optionen
[System.Environment]::SetEnvironmentVariable("ADMIN_AUTH_DISABLED", "1", "Machine")
[System.Environment]::SetEnvironmentVariable("MA_COOKIE_SECURE", "false", "Machine")
[System.Environment]::SetEnvironmentVariable("MA_DEV_AUTOLOGIN", "1", "Machine")

Write-Output "✅ Alle Variablen erfolgreich gesetzt!"
Read-Host "Drücke Enter zum Beenden..."
