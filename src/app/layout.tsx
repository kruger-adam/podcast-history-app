import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Podcast History",
  description: "Share your podcast listening history",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
        <script dangerouslySetInnerHTML={{
          __html: `document.addEventListener('click',function(e){if(e.target.classList.contains('note-toggle')){e.target.closest('.episode-notes').classList.toggle('expanded');}});`
        }} />
      </body>
    </html>
  );
}
