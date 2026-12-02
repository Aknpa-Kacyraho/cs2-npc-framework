# Minimal Source RCON client.
#
#   . .\scripts\rcon.ps1
#   Send-Rcon -HostName 172.25.80.1 -Port 27015 -Password test123 -Command "npc_kill"
#
# Used by the CD-03 tests to drive VScript cheat commands from outside the game.
# ASCII only.

function Read-RconPacket([System.Net.Sockets.NetworkStream]$Stream) {
    $sizeBytes = New-Object byte[] 4
    $read = 0
    while ($read -lt 4) {
        $n = $Stream.Read($sizeBytes, $read, 4 - $read)
        if ($n -le 0) { throw "connection closed while reading size" }
        $read += $n
    }
    $size = [BitConverter]::ToInt32($sizeBytes, 0)

    $payload = New-Object byte[] $size
    $read = 0
    while ($read -lt $size) {
        $n = $Stream.Read($payload, $read, $size - $read)
        if ($n -le 0) { throw "connection closed while reading payload" }
        $read += $n
    }

    return @{
        Id   = [BitConverter]::ToInt32($payload, 0)
        Type = [BitConverter]::ToInt32($payload, 4)
        Body = [Text.Encoding]::UTF8.GetString($payload, 8, $size - 10)
    }
}

function Send-RconPacket([System.Net.Sockets.NetworkStream]$Stream, [int]$Id, [int]$Type, [string]$Body) {
    $bodyBytes = [Text.Encoding]::UTF8.GetBytes($Body)
    $size = 4 + 4 + $bodyBytes.Length + 2
    $buffer = New-Object byte[] (4 + $size)

    [BitConverter]::GetBytes([int]$size).CopyTo($buffer, 0)
    [BitConverter]::GetBytes([int]$Id).CopyTo($buffer, 4)
    [BitConverter]::GetBytes([int]$Type).CopyTo($buffer, 8)
    $bodyBytes.CopyTo($buffer, 12)

    $Stream.Write($buffer, 0, $buffer.Length)
    $Stream.Flush()
}

function Send-Rcon {
    param(
        [string]$HostName = "127.0.0.1",
        [int]$Port = 27015,
        [string]$Password = "test123",
        [Parameter(Mandatory = $true)][string]$Command,
        [int]$TimeoutMs = 4000
    )

    $client = New-Object System.Net.Sockets.TcpClient
    $client.ReceiveTimeout = $TimeoutMs
    $client.SendTimeout = $TimeoutMs

    try {
        $client.Connect($HostName, $Port)
        $stream = $client.GetStream()

        # auth
        Send-RconPacket $stream 1 3 $Password
        $auth = Read-RconPacket $stream
        if ($auth.Id -eq -1) {
            throw "rcon auth failed"
        }

        # command
        Send-RconPacket $stream 2 2 $Command
        $response = Read-RconPacket $stream
        return $response.Body
    }
    finally {
        $client.Close()
    }
}
