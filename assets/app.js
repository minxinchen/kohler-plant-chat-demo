/* Author: Codex (GPT-5) · 2026-08-13 */
(() => {
  "use strict";

  const state = { data: null };
  const conversation = document.querySelector("#conversation");
  const form = document.querySelector("#chat-form");
  const question = document.querySelector("#question");
  const askButton = document.querySelector("#ask-button");
  const charCount = document.querySelector("#char-count");
  const dataStatus = document.querySelector("#data-status");
  const plantList = document.querySelector("#plant-list");

  const topicRoutes = [
    { terms: ["便秘", "constipation", "podophyllin", "瀉下", "purgative"], plant: "kohler-v1-podophyllum-peltatum", intent: "historical_use" },
    { terms: ["penawar", "djambi", "毛狀", "golden hairs"], plant: "kohler-v4-cibotium-barometz", intent: "anatomy" },
    { terms: ["士的寧", "strychnine", "毒", "toxic", "poison"], plant: "kohler-v2-strychnos-nux-vomica", intent: "constituents" },
    { terms: ["木瓜蛋白酶", "papain", "papayotin"], plant: "kohler-v3-carica-papaya", intent: "constituents" },
    { terms: ["atropin", "atropine", "顛茄鹼"], plant: "kohler-v1-atropa-belladonna", intent: "constituents" },
    { terms: ["piperin", "piperine", "胡椒鹼"], plant: "kohler-v2-piper-nigrum", intent: "constituents" },
    { terms: ["senegin", "saponin", "皂苷"], plant: "kohler-v2-polygala-senega", intent: "constituents" },
    { terms: ["iodine", "iod", "碘", "cloustoni", "cloustonii"], plant: "kohler-v2-laminaria-hyperborea", intent: "constituents" },
  ];

  const intentTerms = [
    ["taxonomy", ["分類", "學名", "異名", "科屬", "scientific name", "taxonomy", "synonym"]],
    ["distribution", ["分布", "產地", "哪裡", "where", "distribution", "occur", "native"]],
    ["flowering", ["花期", "開花", "flower", "bloom"]],
    ["anatomy", ["解剖", "橫切", "組織", "anatomy", "cross-section"]],
    ["description", ["描述", "外觀", "形態", "長什麼", "describe", "appearance", "look like"]],
    ["constituents", ["成分", "含有", "化學", "鹼", "皂苷", "碘", "constituent", "contain", "compound", "piperine", "papain", "strychnine", "atropine"]],
    ["historical_use", ["歷史", "用途", "便秘", "使用", "use", "used", "history", "constipation"]],
    ["plate_description", ["圖版", "圖像", "插圖", "plate", "illustration"]],
    ["other", ["比較", "差別", "有毒", "毒性", "compare", "difference", "toxic", "poison"]],
  ];

  const medicalAdvice = /(?:我可以|我該|我應該|可以用|能不能用|幫我治|治療我的|怎麼吃|劑量|用量|自行使用|can i|should i|can .* use|treat my|dosage|how much|self-medicate)/i;
  const imageQuestion = /(?:上傳|照片|圖片|辨識|看圖|image|photo|picture|identify this)/i;

  function normalized(value) {
    return value.normalize("NFKC").toLocaleLowerCase("zh-TW").replace(/\s+/g, " ").trim();
  }

  function findTopic(query) {
    const q = normalized(query);
    return topicRoutes.find((route) => route.terms.some((term) => q.includes(normalized(term)))) || null;
  }

  function findPlant(query, route) {
    const q = normalized(query);
    const candidates = state.data.records.flatMap((record) => [record.display_name, ...record.aliases]
      .filter(Boolean)
      .map((alias) => ({ record, alias: normalized(alias) })))
      .sort((a, b) => b.alias.length - a.alias.length);
    const explicit = candidates.find((candidate) => candidate.alias.length >= 2 && q.includes(candidate.alias))?.record;
    return explicit || (route ? state.data.records.find((record) => record.record_id === route.plant) : null) || null;
  }

  function findIntent(query, route) {
    if (route?.intent) return route.intent;
    const q = normalized(query);
    return intentTerms.find(([, terms]) => terms.some((term) => q.includes(normalized(term))))?.[0] || null;
  }

  function findSection(record, intent) {
    if (!intent) return record.sections.find((section) => section.section_type === "taxonomy") || record.sections[0];
    return record.sections.find((section) => section.section_type === intent)
      || (intent === "other" ? record.sections.find((section) => section.section_type === "constituents") : null);
  }

  function volumeLabel(sourceId) {
    const match = sourceId.match(/volume-(\d+)/);
    return match ? `第 ${match[1]} 冊` : sourceId;
  }

  function answer(query) {
    if (!state.data) return { kind: "error", text: "資料尚未完成載入，請稍後再試。" };
    if (imageQuestion.test(query)) {
      return { kind: "boundary", text: "這個 v0.1.0 只開放已核准文字證據，尚未啟用圖像辨識或圖版推理。我不會根據照片猜植物。" };
    }

    const route = findTopic(query);
    const record = findPlant(query, route);
    const intent = findIntent(query, route);
    if (!record) {
      const safety = medicalAdvice.test(query) ? "另外，這裡不提供診斷、劑量或自行用藥建議。" : "";
      return {
        kind: "boundary",
        text: `目前 8 筆已核准書證裡，找不到能支持這個問題的植物或內容，因此不作答。${safety}`,
      };
    }
    if (medicalAdvice.test(query) && !intent) {
      return {
        kind: "boundary",
        title: record.display_name,
        text: "這個問題要求實際治療、劑量或使用方法；本測試版不提供這類醫療建議，也不會從歷史書證推導現代用法。",
      };
    }

    const section = findSection(record, intent);
    if (!section) {
      return {
        kind: "boundary",
        title: record.display_name,
        text: "這筆植物雖已收錄，但現有已核准段落沒有足夠證據回答你問的項目。",
      };
    }

    const safetyWarning = medicalAdvice.test(query)
      ? "你問法涉及實際使用或治療：上面只能視為歷史書證，不代表現代療效，更不是自行用藥建議。"
      : (section.section_type === "historical_use" ? "歷史用途只作文獻說明，不提供現代治療或劑量建議。" : null);
    return {
      kind: "answer",
      title: `${record.display_name} · ${record.accepted_scientific_name || record.book_scientific_name}`,
      text: section.zh_tw_rendering,
      citations: section.citations,
      nameSource: record.name_sources[0] || null,
      warning: safetyWarning,
    };
  }

  function addMessage(text, role, result = null) {
    const article = document.createElement("article");
    article.className = `message message-${role}`;
    if (role === "bot") {
      const avatar = document.createElement("div");
      avatar.className = "avatar";
      avatar.setAttribute("aria-hidden", "true");
      avatar.textContent = "葉";
      article.append(avatar);
    }
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    if (result?.title) {
      const title = document.createElement("p");
      title.className = "answer-title";
      title.textContent = result.title;
      bubble.append(title);
    }
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    bubble.append(paragraph);
    if (result?.citations?.length) {
      const cites = document.createElement("p");
      cites.className = "citation-list";
      const unique = [...new Map(result.citations.map((cite) => [`${cite.source_id}-${cite.pdf_page}`, cite])).values()];
      cites.textContent = `書證：${unique.map((cite) => `${volumeLabel(cite.source_id)}，PDF p.${cite.pdf_page}`).join("；")}`;
      bubble.append(cites);
    }
    if (result?.nameSource) {
      const source = document.createElement("p");
      source.className = "citation-list";
      source.textContent = `台灣名稱來源：${result.nameSource.authority}`;
      bubble.append(source);
    }
    if (result?.warning) {
      const warning = document.createElement("p");
      warning.className = "answer-warning";
      warning.textContent = result.warning;
      bubble.append(warning);
    }
    article.append(bubble);
    conversation.append(article);
    conversation.scrollTop = conversation.scrollHeight;
  }

  function renderPlants() {
    plantList.replaceChildren();
    state.data.records.forEach((record) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = record.display_name;
      button.title = record.accepted_scientific_name || record.book_scientific_name;
      button.addEventListener("click", () => {
        question.value = `請介紹${record.display_name}的分類與書中記載。`;
        question.dispatchEvent(new Event("input"));
        question.focus();
      });
      plantList.append(button);
    });
    plantList.setAttribute("aria-busy", "false");
  }

  async function loadData() {
    try {
      const response = await fetch("data/knowledge.json", { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      state.data = await response.json();
      if (state.data.meta.approved_records !== 8) throw new Error("unexpected record count");
      dataStatus.textContent = `${state.data.meta.approved_records} 筆核准書證可用`;
      dataStatus.classList.add("ready");
      renderPlants();
    } catch (error) {
      dataStatus.textContent = "書證載入失敗";
      dataStatus.classList.add("error");
      askButton.disabled = true;
      plantList.textContent = "無法載入資料，請重新整理頁面。";
      console.error(error);
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = question.value.trim();
    if (!query) return;
    addMessage(query, "user");
    const result = answer(query);
    addMessage(result.text, "bot", result);
    question.value = "";
    question.dispatchEvent(new Event("input"));
    question.focus();
  });

  question.addEventListener("input", () => { charCount.textContent = `${question.value.length} / 500`; });
  document.querySelectorAll("[data-question]").forEach((button) => {
    button.addEventListener("click", () => {
      question.value = button.dataset.question;
      question.dispatchEvent(new Event("input"));
      form.requestSubmit();
    });
  });
  loadData();
})();
