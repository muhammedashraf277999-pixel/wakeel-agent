$ErrorActionPreference='Continue'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$as=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0]
function Await($op,$t){$k=$as.MakeGenericMethod($t).Invoke($null,@($op));if(-not $k.Wait(20000)){throw 'timed out'};$k.Result}
[void][Windows.UI.Notifications.Management.UserNotificationListener,Windows.UI.Notifications.Management,ContentType=WindowsRuntime]
[void][Windows.UI.Notifications.UserNotification,Windows.UI.Notifications,ContentType=WindowsRuntime]
[void][Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]
[void][Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom,ContentType=WindowsRuntime]
"identity: $([Environment]::OSVersion.Version) interactive=$([Environment]::UserInteractive)"
$l=[Windows.UI.Notifications.Management.UserNotificationListener]::Current
"status before: $($l.GetAccessStatus())"
try{"request: $(Await ($l.RequestAccessAsync()) ([Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus]))"}catch{"request failed: $_"}
$x=New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml('<toast><visual><binding template="ToastGeneric"><text>Test group</text><text>Mona: hello 123</text></binding></visual></toast>')
try{[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe').Show((New-Object Windows.UI.Notifications.ToastNotification $x));'toast shown'}catch{"toast failed: $_"}
Start-Sleep 4
try{$n=Await ($l.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)) ([System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]]);"count: $($n.Count)";foreach($i in $n){$b=$i.Notification.Visual.GetBinding('ToastGeneric');"$($i.AppInfo.DisplayInfo.DisplayName) | $(($b.GetTextElements()|%{$_.Text}) -join ' / ')"}}catch{"read failed: $_"}
exit 0
