param(
    [Parameter(Mandatory = $true)] [string] $InputPath,
    [Parameter(Mandatory = $true)] [string] $OutputPath
)

Add-Type -AssemblyName System.IO.Compression.FileSystem

$mainNs = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
$relNs = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

$tempRoot = Join-Path $env:TEMP ('urovo-xlsx-' + [guid]::NewGuid().ToString('N'))
[System.IO.Compression.ZipFile]::ExtractToDirectory($InputPath, $tempRoot)

function Load-Xml([string] $path) {
    $doc = New-Object System.Xml.XmlDocument
    $doc.PreserveWhitespace = $true
    $doc.Load($path)
    return $doc
}

function Save-Xml([System.Xml.XmlDocument] $doc, [string] $path) {
    $settings = New-Object System.Xml.XmlWriterSettings
    $settings.Encoding = New-Object System.Text.UTF8Encoding($false)
    $settings.Indent = $false
    $writer = [System.Xml.XmlWriter]::Create($path, $settings)
    try { $doc.Save($writer) } finally { $writer.Dispose() }
}

function Get-ColumnNumber([string] $cellRef) {
    $letters = ([regex]::Match($cellRef, '^[A-Z]+')).Value
    $number = 0
    foreach ($ch in $letters.ToCharArray()) {
        $number = ($number * 26) + ([int][char]$ch - [int][char]'A' + 1)
    }
    return $number
}

function Get-OrCreateCell([System.Xml.XmlDocument] $doc, [string] $address) {
    $ns = New-Object System.Xml.XmlNamespaceManager($doc.NameTable)
    $ns.AddNamespace('m', $mainNs)
    $cell = $doc.SelectSingleNode("//m:c[@r='$address']", $ns)
    if ($null -ne $cell) { return $cell }

    $rowNumber = ([regex]::Match($address, '\d+$')).Value
    $row = $doc.SelectSingleNode("//m:row[@r='$rowNumber']", $ns)
    if ($null -eq $row) { throw "Row $rowNumber not found for $address" }

    $cell = $doc.CreateElement('c', $mainNs)
    $cell.SetAttribute('r', $address)
    $newColumn = Get-ColumnNumber $address
    $insertBefore = $null
    foreach ($existing in @($row.SelectNodes('./m:c', $ns))) {
        if ((Get-ColumnNumber $existing.GetAttribute('r')) -gt $newColumn) {
            $insertBefore = $existing
            break
        }
    }
    if ($null -ne $insertBefore) { [void]$row.InsertBefore($cell, $insertBefore) }
    else { [void]$row.AppendChild($cell) }
    return $cell
}

function Set-Cell([System.Xml.XmlDocument] $doc, [string] $address, [AllowNull()][object] $value) {
    $cell = Get-OrCreateCell $doc $address
    while ($cell.HasChildNodes) { [void]$cell.RemoveChild($cell.FirstChild) }
    $cell.RemoveAttribute('t')
    if ($null -eq $value -or [string]::IsNullOrEmpty([string]$value)) { return }

    $text = [string]$value
    $numeric = 0.0
    if ([double]::TryParse($text, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$numeric) -and $text -match '^-?\d+(\.\d+)?$') {
        $v = $doc.CreateElement('v', $mainNs)
        $v.InnerText = $text
        [void]$cell.AppendChild($v)
    }
    else {
        $cell.SetAttribute('t', 'inlineStr')
        $is = $doc.CreateElement('is', $mainNs)
        $t = $doc.CreateElement('t', $mainNs)
        [void]$t.SetAttribute('space', 'http://www.w3.org/XML/1998/namespace', 'preserve')
        $t.InnerText = $text
        [void]$is.AppendChild($t)
        [void]$cell.AppendChild($is)
    }
}

function Set-RowValues([System.Xml.XmlDocument] $doc, [int] $rowNumber, [hashtable] $values) {
    foreach ($key in $values.Keys) { Set-Cell $doc ("$key$rowNumber") $values[$key] }
}

try {
    $sheet1Path = Join-Path $tempRoot 'xl/worksheets/sheet1.xml'
    $sheet2Path = Join-Path $tempRoot 'xl/worksheets/sheet2.xml'
    $sheet4Path = Join-Path $tempRoot 'xl/worksheets/sheet4.xml'
    $table4Path = Join-Path $tempRoot 'xl/tables/table4.xml'

    $sheet1 = Load-Xml $sheet1Path
    $sheet2 = Load-Xml $sheet2Path

    # Add the official homepage summaries for catalog rows that previously only had a model and URL.
    $catalogDescriptions = @{
        14 = 'Máy tính đeo Android giúp nhân viên rảnh tay từ quét mã đến hoàn thành công việc.'
        15 = 'Máy quét đeo tay cho thao tác quét rảnh tay trong quy trình tần suất cao.'
        16 = 'Máy tính đeo giúp người dùng luôn kết nối và rảnh cả hai tay.'
        17 = 'Máy tính bảng thương mại tích hợp thanh toán, quét mã, RFID và tính di động doanh nghiệp.'
        18 = 'Thiết bị kiểm tra giá thông minh giúp tra cứu sản phẩm nhanh và tự phục vụ.'
        19 = 'Máy tính bảng doanh nghiệp cho quy trình nhiều thông tin, màn hình lớn và làm việc dài ca.'
        20 = 'Máy tính bảng doanh nghiệp 8 inch có các nút vật lý.'
        21 = 'Đầu đọc RFID UHF cầm tay tích hợp RFID tầm ngắn và quét mã vạch chuyên dụng.'
        22 = 'Đầu đọc RFID UHF dạng sled gắn nam châm với thiết bị di động tương thích.'
        23 = 'Đầu đọc RFID UHF công suất cao cho thu thập thẻ tầm xa, mật độ cao.'
        24 = 'Đầu đọc RFID UHF mỏng nhẹ với khả năng đọc tầm xa.'
        25 = 'Đầu đọc RFID UHF tích hợp cho thu thập tốc độ cao, kiểm soát ra vào và theo dõi tầm xa.'
        26 = 'Đầu đọc RFID để bàn nhỏ gọn cho việc đọc thẻ chính xác trong bán lẻ.'
        27 = 'Đầu đọc RFID UHF cố định thông minh với 8 cổng anten cho vùng phủ linh hoạt và thu thập khối lượng lớn.'
        28 = 'Máy in nhãn di động cho phép quét, in, bóc và dán nhãn trong một quy trình.'
        29 = 'Máy in RFID để bàn in và mã hóa nhãn RFID trong một quy trình tinh gọn.'
        30 = 'Máy quét mã vạch không dây thiết kế cong, công thái học cho bán lẻ hiện đại.'
        31 = 'Máy quét mã vạch công nghiệp không dây cho DPM và mã vạch khó trong môi trường khắc nghiệt.'
        32 = 'Máy quét mã vạch công nghiệp có dây thuộc dòng UROVO CODEK cho môi trường khắc nghiệt.'
        33 = 'Máy in di động 3 inch bền chắc cho kho vận và sản xuất.'
        34 = 'Máy in di động 4 inch cho in biên lai và nhãn khổ rộng tại hiện trường.'
        35 = 'Máy in di động 3 inch hỗ trợ in hai màu cho bán lẻ và công việc hiện trường.'
        36 = 'Thiết bị thanh toán Android nhỏ gọn có bàn phím vật lý cho giao dịch hằng ngày.'
        37 = 'Smart POS Android nhỏ gọn với màn hình hướng khách hàng tùy chọn.'
        38 = 'Smart POS Android bền chắc cho thanh toán tin cậy trong môi trường tuyến đầu.'
        39 = 'Smart POS cầm tay tích hợp thanh toán, quét mã và in ấn cho dịch vụ di động.'
        40 = 'Thiết bị thanh toán Android kết hợp thanh toán bảo mật và máy in biên lai tích hợp.'
        41 = 'Smart POS Android cao cấp với tương tác hai màn hình và máy in tích hợp.'
        42 = 'Thiết bị SoftPOS Android siêu nhẹ, hiệu năng cao cho thanh toán di động.'
    }
    foreach ($row in $catalogDescriptions.Keys) {
        Set-Cell $sheet1 ("F$row") $catalogDescriptions[$row]
    }

    # Complete the normalized Mobile Computer fields from each product's official Specifications table.
    $specs = @{
        2  = @{ B='2.9'; C='Android 15 (nâng cấp đến 20)'; D='8'; E='128'; F='12 GB + 256 GB (tùy chọn)'; G='6'; H='1080 × 2160'; I='4000'; J='165 × 76,2 × 12,9'; K='222'; L='IP67'; M='1.5'; N='Wi-Fi 7'; O='6'; P='5G'; Q='Có'; R='Tích hợp'; S='16'; T='8'; U='Tiêu chuẩn; tùy chọn tầm xa'; V='−20 đến 60 °C' }
        3  = @{ B='2.9'; C='Android 15 (nâng cấp đến 20)'; D='8'; E='128'; F='12 GB + 256 GB (tùy chọn)'; G='6'; H='1080 × 2160'; I='5200'; J='169 × 78,2 × 15,8'; K='270'; L='IP68'; M='1.8'; N='Wi-Fi 7'; O='6'; P='5G'; Q='Có'; R='Tích hợp'; S='50'; T='8'; U='Tiêu chuẩn; tùy chọn tầm xa'; V='−20 đến 60 °C' }
        4  = @{ B='2.5'; C='Android 15 (nâng cấp đến 20)'; D='8'; E='128'; G='6.6'; H='1080 × 2408'; I='4500'; J='170,5 × 78,1 × 10,4'; K='236'; L='IP68'; M='1.5'; N='Wi-Fi 6E'; O='5.4'; P='5G'; Q='Có'; R='Tùy chọn'; S='50'; T='8'; U='Tiêu chuẩn; đặt mặt sau'; V='−20 đến 60 °C' }
        5  = @{ B='2.4'; C='Android 13 / 15'; D='4'; E='64'; F='8 GB + 128 GB (tùy chọn)'; G='6.5'; H='720 × 1600; tùy chọn 1080 × 2408'; I='5000'; J='175,8 × 76,5 × 14,5'; K='283'; L='IP68'; M='1.5'; N='Wi-Fi 6E'; P='5G'; Q='Có'; S='13'; T='5'; U='1D/2D chuyên dụng'; V='−20 đến 60 °C' }
        6  = @{ B='2.45'; C='Android 11 / 13 (nâng cấp đến 16)'; D='4'; E='64'; F='6 GB + 64 GB; 8 GB + 128 GB (tùy chọn)'; G='5.7'; H='720 × 1440'; I='5000'; J='162,6 × 76 × 13,6'; K='265'; L='IP67'; M='1.5'; N='Wi-Fi 6 ready (2,4/5 GHz)'; O='5'; P='4G'; Q='Có'; S='13'; T='5'; U='1D/2D'; V='−20 đến 60 °C' }
        7  = @{ B='2.4'; C='Android 16 (nâng cấp đến 20)'; D='4'; E='64'; F='6 GB + 64 GB; 8 GB + 128 GB (tùy chọn)'; G='5.7'; H='720 × 1440; tùy chọn 1080 × 2160'; I='5000'; J='162,6 × 76 × 13,6'; K='265'; L='IP67'; M='1.5'; N='Wi-Fi 6E'; O='5.3'; P='4G'; Q='Có'; S='16'; T='5'; U='Tiêu chuẩn; tùy chọn tầm xa'; V='−20 đến 60 °C' }
        8  = @{ B='2.4'; C='Android 16 (nâng cấp đến 20)'; D='4'; E='64'; F='6 GB + 64 GB; 8 GB + 128 GB (tùy chọn)'; G='5.7'; H='720 × 1440; tùy chọn 1080 × 2160'; I='5000'; J='162,6 × 76 × 13,6'; K='265'; L='IP67'; M='1.5'; N='Wi-Fi 6E'; O='5.3'; P='4G'; Q='Có'; S='16'; T='5'; U='Tiêu chuẩn; tùy chọn FlexRange'; V='−20 đến 60 °C' }
        9  = @{ B='2.9'; C='Android 15 (nâng cấp đến 20)'; D='8'; E='128'; G='5'; H='1280 × 720; tùy chọn 1920 × 1080'; I='4900'; J='217,5 × 73 × 19'; K='302'; L='IP65'; M='1.5'; N='Wi-Fi 6E'; O='5.3'; Q='Có'; S='16'; U='Tiêu chuẩn; tùy chọn FlexRange'; V='−10 đến 50 °C' }
        10 = @{ B='2.0'; C='Android 14'; D='4'; E='64'; G='3.5'; H='640 × 960; tùy chọn 320 × 480'; I='4900'; J='185,1 × 66,8 × 31,7'; K='248'; L='IP65'; M='1.5'; N='Wi-Fi hai băng tần (2,4/5 GHz)'; O='5'; P='4G/3G/2G'; Q='Có'; S='13'; U='Quét mã vạch 360°'; V='−20 đến 60 °C' }
        11 = @{ B='2.45'; C='Android 13 (GMS/AER)'; D='4'; E='64'; G='4'; H='480 × 800'; I='5200'; J='199 × 58 × 29'; K='425'; L='IP68'; M='1.8'; N='Wi-Fi 6'; O='5'; P='4G'; S='13'; U='Tiêu chuẩn; tùy chọn tầm xa đến 15 m'; V='−20 đến 50 °C (bản kho lạnh −30 °C)' }
        12 = @{ B='2.0'; C='Android 12 / 14'; D='4'; E='64'; G='5.5'; H='720 × 1440'; I='5000'; J='156,9 × 72,3 × 16,9'; K='266'; L='IP67'; M='1.5'; N='Wi-Fi hai băng tần (2,4/5 GHz)'; Q='Có'; S='13'; T='5'; U='1D/2D chuyên dụng'; V='−20 đến 60 °C' }
        13 = @{ B='2.0'; C='Android 12 / 14'; D='4'; E='64'; G='4'; H='480 × 800'; I='5000'; J='165,7 × 66 × 18'; K='268'; L='IP67'; M='1.5'; N='Wi-Fi hai băng tần (2,4/5 GHz)'; P='4G'; Q='Tùy chọn'; S='13'; T='Không; tùy chọn 2'; U='1D/2D, hỗ trợ DPM'; V='−20 đến 60 °C' }
    }
    foreach ($row in $specs.Keys) { Set-RowValues $sheet2 ([int]$row) $specs[$row] }

    # Resolve the open RT30 verification note after adding the official page/PDF values.
    Set-Cell $sheet1 'G2' ''
    Set-Cell $sheet1 'G3' ''
    Set-Cell $sheet1 'G10' 'Đã đối chiếu trang RT30 và PDF thông số chính thức'
    Set-Cell $sheet1 'I10' 'Đủ thông số trang sản phẩm + PDF'
    Set-Cell $sheet1 'G12' ''
    Set-Cell $sheet1 'G13' 'Trang sản phẩm ghi 268 g với pin tiêu chuẩn'

    Save-Xml $sheet1 $sheet1Path
    Save-Xml $sheet2 $sheet2Path

    # Add the RT30 official specification PDF to the document index.
    $sheet4 = Load-Xml $sheet4Path
    $ns4 = New-Object System.Xml.XmlNamespaceManager($sheet4.NameTable)
    $ns4.AddNamespace('m', $mainNs)
    $sheetData4 = $sheet4.SelectSingleNode('//m:sheetData', $ns4)
    $newRow = $sheet4.CreateElement('row', $mainNs)
    $newRow.SetAttribute('r', '59')
    $docCells = @{
        A = 'RT30'
        B = 'Tài liệu PDF'
        C = 'Bảng thông số'
        D = 'https://www.urovo.com/sites/default/files/products/downloads/RT30-EN--SPEC-20260908.pdf'
    }
    foreach ($col in @('A','B','C','D')) {
        $cell = $sheet4.CreateElement('c', $mainNs)
        $cell.SetAttribute('r', "$col`59")
        $cell.SetAttribute('t', 'inlineStr')
        $is = $sheet4.CreateElement('is', $mainNs)
        $t = $sheet4.CreateElement('t', $mainNs)
        [void]$t.SetAttribute('space', 'http://www.w3.org/XML/1998/namespace', 'preserve')
        $t.InnerText = $docCells[$col]
        [void]$is.AppendChild($t)
        [void]$cell.AppendChild($is)
        [void]$newRow.AppendChild($cell)
    }
    [void]$sheetData4.AppendChild($newRow)
    $dimension4 = $sheet4.SelectSingleNode('//m:dimension', $ns4)
    if ($null -ne $dimension4) { $dimension4.SetAttribute('ref', 'A1:D59') }
    Save-Xml $sheet4 $sheet4Path

    if (Test-Path -LiteralPath $table4Path) {
        $table4 = Load-Xml $table4Path
        [void]$table4.DocumentElement.SetAttribute('ref', 'A1:D59')
        Save-Xml $table4 $table4Path
    }

    $outputParent = Split-Path -Parent $OutputPath
    if (-not (Test-Path -LiteralPath $outputParent)) { New-Item -ItemType Directory -Path $outputParent | Out-Null }
    if (Test-Path -LiteralPath $OutputPath) { Remove-Item -LiteralPath $OutputPath -Force }
    # Write package entry names with the forward slashes required by Open XML.
    $outputStream = [System.IO.File]::Create($OutputPath)
    $archive = New-Object System.IO.Compression.ZipArchive($outputStream, [System.IO.Compression.ZipArchiveMode]::Create, $false)
    try {
        foreach ($file in Get-ChildItem -LiteralPath $tempRoot -Recurse -File) {
            $relative = $file.FullName.Substring($tempRoot.Length + 1).Replace('\', '/')
            $entry = $archive.CreateEntry($relative, [System.IO.Compression.CompressionLevel]::Optimal)
            $inputStream = [System.IO.File]::OpenRead($file.FullName)
            $entryStream = $entry.Open()
            try { $inputStream.CopyTo($entryStream) } finally { $entryStream.Dispose(); $inputStream.Dispose() }
        }
    }
    finally {
        $archive.Dispose()
        $outputStream.Dispose()
    }
}
finally {
    if (Test-Path -LiteralPath $tempRoot) { Remove-Item -LiteralPath $tempRoot -Recurse -Force }
}

Write-Output "Created: $OutputPath"
