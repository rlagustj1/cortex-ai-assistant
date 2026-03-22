"use client";

import { useEffect, useRef, useState, memo } from "react";
import mermaid from "mermaid";

const MermaidGraph = memo(({ chart }: { chart: string }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    mermaid.initialize({
      startOnLoad: false,
      theme: "dark",
      securityLevel: "loose",
    });
    
    let isMounted = true;
    
    const renderChart = async () => {
      if (containerRef.current) {
        try {
          const id = `mermaid-${Math.random().toString(36).substr(2, 9)}`;
          const { svg } = await mermaid.render(id, chart);
          if (isMounted) setSvg(svg);
        } catch (e) {
          console.error("Mermaid parsing failed", e);
        }
      }
    };
    
    renderChart();
    
    return () => {
      isMounted = false;
    };
  }, [chart]);

  return (
    <div 
      ref={containerRef} 
      className="mermaid-wrapper fade-in" 
      dangerouslySetInnerHTML={{ __html: svg }} 
      style={{
        background: "rgba(0,0,0,0.3)",
        padding: "20px",
        borderRadius: "16px",
        border: "1px solid var(--border-color)",
        display: "flex",
        justifyContent: "center",
        overflowX: "auto",
        margin: "16px 0",
        minHeight: "150px" // 렌더링 전/후 크기 차이 방지
      }}
    />
  );
});

MermaidGraph.displayName = "MermaidGraph";
export default MermaidGraph;
