param([int]$ParentId)
# Pede ao Windows para nao dormir enquanto o jogo estiver aberto. Termina junto com o jogo.
$sig = '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);'
$power = Add-Type -MemberDefinition $sig -Name Power -Namespace Bingo -PassThru
while (Get-Process -Id $ParentId -ErrorAction SilentlyContinue) {
    # ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED
    [void]$power::SetThreadExecutionState([uint32]2147483651)
    Start-Sleep -Seconds 5
}
