// Chú thích được ghép theo mã nội dung trong tên ảnh để dùng chung cho các sản phẩm.
window.UrovoVI = (() => {
  let entries = {}
  const measure = document.createElement("canvas").getContext("2d")
  measure.font = "bold 100px Arial"

  function lookup(url) {
    const match = /-([0-9a-f]{12})\.\w+(?:[?#].*)?$/i.exec(url)
    return match ? entries[match[1]] : undefined
  }

  function create(url, title, lazy = false, icon = "") {
    const entry = lookup(url)
    const frame = document.createElement("span")
    frame.className = "urovo-vi"
    const img = new Image()
    img.alt = title || entry?.title || "Ảnh UROVO"
    if (lazy) img.loading = "lazy"
    frame.append(img)

    img.onload = () => {
      const ratio = img.naturalWidth / img.naturalHeight
      frame.style.setProperty("--ti-le", ratio)
      frame.querySelectorAll(".urovo-chu").forEach(node => node.remove())
      for (const [x, y, w, h, text, theme = "sang"] of entry?.layers || []) {
        const layer = document.createElement("span")
        layer.className = "urovo-chu " + theme
        layer.textContent = text
        layer.lang = "vi"
        const lines = text.split("\n")
        const width = Math.max(...lines.map(line => measure.measureText(line).width)) / 100
        // Cỡ chữ theo chiều rộng ảnh. Chừa khoảng trống cho dấu và mép nhãn.
        const font = Math.min(w * .91 / width, h * .78 / (ratio * lines.length), 6)
        Object.assign(layer.style, {
          left: x + "%", top: y + "%", width: w + "%", height: h + "%",
          fontSize: font + "cqw"
        })
        frame.append(layer)
      }
    }
    // Chỉ đặt màu cho bản hiển thị. Biểu tượng gốc vẫn ở nguyên trên đĩa.
    if (icon) {
      const styled = icon.replace("<svg ", '<svg style="--primary:#143655;--background:#143655" ')
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(styled)
    } else {
      img.src = url
    }
    return frame
  }
  return {setup(data) { entries = data }, lookup, create}
})()
