export const metadata = {
  title: "最佳投手评分",
  description: "导入多CSV计算最佳投手评分并展示结果"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body style={{ maxWidth: 1200, margin: "0 auto", padding: 16, fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', 'Apple Color Emoji', 'Segoe UI Emoji'" }}>
        {children}
      </body>
    </html>
  );
}


