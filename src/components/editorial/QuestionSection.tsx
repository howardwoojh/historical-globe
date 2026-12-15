const QUESTIONS = [
  {
    topic: "人口",
    question: "世界人口发生了怎样的变化？",
    detail: "追踪各国年度估算，并留意 1950 年的数据源转换。",
    className: "md:col-span-7",
  },
  {
    topic: "经济发展",
    question: "哪些国家经历了最显著的经济发展？",
    detail: "比较重建的人均 GDP 序列，同时不隐藏稀疏的历史数据覆盖。",
    className: "md:col-span-5",
  },
  {
    topic: "环境",
    question: "工业化如何改变了环境？",
    detail: "追踪属地化石燃料及工业 CO₂ 排放随时间的变化。",
    className: "md:col-start-4 md:col-span-9",
  },
] as const;

export function QuestionSection() {
  return (
    <section aria-labelledby="questions-title" className="border-y border-border bg-card/20">
      <div className="mx-auto max-w-[1440px] px-4 py-20 md:px-8 md:py-28">
        <h2
          id="questions-title"
          className="max-w-3xl font-display text-4xl leading-tight tracking-tight md:text-6xl"
        >
          三个问题，构成这部历史地图集。
        </h2>
        <div className="mt-14 grid gap-x-10 gap-y-12 md:grid-cols-12">
          {QUESTIONS.map((item) => (
            <article
              key={item.topic}
              className={`${item.className} rounded-2xl border border-border bg-card/72 p-6 shadow-[0_18px_46px_rgb(0_0_0_/_0.18)]`}
            >
              <p className="text-sm font-medium text-primary">{item.topic}</p>
              <h3 className="mt-3 max-w-2xl font-display text-2xl leading-snug tracking-tight md:text-3xl">
                {item.question}
              </h3>
              <p className="mt-3 max-w-[48ch] text-sm leading-relaxed text-muted-foreground">
                {item.detail}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
