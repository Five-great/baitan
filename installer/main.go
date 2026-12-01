// 83摊盈助手 · 免安装桌面版启动器
//
// 把 npm run build 生成的 dist 目录整个嵌进二进制，运行时在本机起一个只读静态服务，
// 再打开默认浏览器。这样摊主拿到一个 exe / 可执行文件就能用，不需要装 Node、Python，
// 也不会因为 file:// 打开导致模块和 wasm 加载失败。
package main

import (
	"embed"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"mime"
	"net"
	"net/http"
	"os/exec"
	"runtime"
	"time"
)

//go:embed app
var embedded embed.FS

func init() {
	// 有些系统没有注册 webmanifest / wasm 的 MIME，补上，否则 PWA 和扫码 wasm 会报类型错
	_ = mime.AddExtensionType(".webmanifest", "application/manifest+json")
	_ = mime.AddExtensionType(".wasm", "application/wasm")
}

func main() {
	port := flag.Int("port", 5183, "本地服务端口，被占用时自动往后找")
	lan := flag.Bool("lan", true, "允许同一 Wi-Fi 下的手机访问")
	noOpen := flag.Bool("no-open", false, "只启动服务，不自动打开浏览器")
	flag.Parse()

	sub, err := fs.Sub(embedded, "app")
	if err != nil {
		log.Fatal("安装包内容损坏：", err)
	}
	handler := http.FileServer(http.FS(sub))

	host := "127.0.0.1"
	if *lan {
		host = "0.0.0.0"
	}

	var ln net.Listener
	used := 0
	for p := *port; p < *port+30; p++ {
		ln, err = net.Listen("tcp", fmt.Sprintf("%s:%d", host, p))
		if err == nil {
			used = p
			break
		}
	}
	if ln == nil {
		log.Fatal("端口 5183 起连续 30 个都被占用了，关掉别的服务再试：", err)
	}
	defer ln.Close()

	local := fmt.Sprintf("http://127.0.0.1:%d/", used)
	fmt.Println("")
	fmt.Println("  83摊盈助手 · 免安装版已启动")
	fmt.Println("  ─────────────────────────────")
	fmt.Println("  本机打开：", local)
	if *lan {
		for _, ip := range lanIPs() {
			fmt.Printf("  手机打开：http://%s:%d/  （同一 Wi-Fi）\n", ip, used)
		}
	}
	fmt.Println("")
	fmt.Println("  数据保存在浏览器本机，不会上传。")
	fmt.Println("  这个窗口关掉，服务就停止；账本数据不会丢。")
	fmt.Println("")

	if !*noOpen {
		go func() {
			time.Sleep(350 * time.Millisecond)
			openBrowser(local)
		}()
	}

	server := &http.Server{
		Handler:           withHeaders(handler),
		ReadHeaderTimeout: 8 * time.Second,
	}
	if err := server.Serve(ln); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}

// 静态资源给一个短缓存：升级安装包后文件名带 hash 的 assets 会自然换掉，
// index.html 不缓存，避免用户还看到旧入口。
func withHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" || r.URL.Path == "/index.html" {
			w.Header().Set("Cache-Control", "no-cache")
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		next.ServeHTTP(w, r)
	})
}

func lanIPs() []string {
	var out []string
	ifaces, err := net.Interfaces()
	if err != nil {
		return out
	}
	for _, it := range ifaces {
		if it.Flags&net.FlagUp == 0 || it.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, err := it.Addrs()
		if err != nil {
			continue
		}
		for _, a := range addrs {
			var ip net.IP
			switch v := a.(type) {
			case *net.IPNet:
				ip = v.IP
			case *net.IPAddr:
				ip = v.IP
			}
			if ip == nil || ip.IsLoopback() || ip.To4() == nil {
				continue
			}
			out = append(out, ip.String())
		}
	}
	return out
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	if err := cmd.Start(); err != nil {
		fmt.Println("没能自动打开浏览器，请手动复制上面的地址：", url)
	}
}
