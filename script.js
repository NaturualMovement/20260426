const API_URL = "https://open.neis.go.kr/hub/mealServiceDietInfo";
const OFFICE_CODE = "M10"; // 충청북도교육청
const SCHOOL_CODE = "8031016";

const mealDateInput = document.getElementById("meal-date");
const loadBtn = document.getElementById("load-btn");
const resultTitle = document.getElementById("result-title");
const statusText = document.getElementById("status-text");
const mealList = document.getElementById("meal-list");
const allergyBox = document.getElementById("allergy-box");
const allergyList = document.getElementById("allergy-list");

const ALLERGY_MAP = {
  1: "난류",
  2: "우유",
  3: "메밀",
  4: "땅콩",
  5: "대두",
  6: "밀",
  7: "고등어",
  8: "게",
  9: "새우",
  10: "돼지고기",
  11: "복숭아",
  12: "토마토",
  13: "아황산류",
  14: "호두",
  15: "닭고기",
  16: "쇠고기",
  17: "오징어",
  18: "조개류(굴, 전복, 홍합 포함)",
  19: "잣",
};

function getTodayString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toApiDate(dateString) {
  const compact = dateString.replaceAll("-", "");
  return {
    yymmdd: compact.slice(2), // YYYYMMDD -> YYMMDD (예: 20260427 -> 260427)
    yyyymmdd: compact,
  };
}

function setStatus(message, type = "") {
  statusText.textContent = message;
  statusText.className = `status ${type}`.trim();
}

function clearMeals() {
  mealList.innerHTML = "";
  allergyList.innerHTML = "";
  allergyBox.hidden = true;
}

function extractAllergyNumbers(menuText) {
  const numbers = menuText.match(/\d{1,2}(?=\.|\))/g) || [];
  const uniqueSorted = [...new Set(numbers.map((v) => Number(v)))].sort((a, b) => a - b);
  return uniqueSorted.filter((n) => ALLERGY_MAP[n]);
}

function renderAllergyInfo(menuText) {
  allergyList.innerHTML = "";
  const numbers = extractAllergyNumbers(menuText);

  if (numbers.length === 0) {
    allergyBox.hidden = true;
    return;
  }

  numbers.forEach((num) => {
    const li = document.createElement("li");
    li.textContent = `${num}: ${ALLERGY_MAP[num]}`;
    allergyList.append(li);
  });

  allergyBox.hidden = false;
}

function renderMeals(menuText) {
  clearMeals();
  const items = menuText
    .split(/<br\s*\/?>/i)
    .map((item) => item.trim())
    .filter(Boolean);

  if (items.length === 0) {
    const li = document.createElement("li");
    li.textContent = "등록된 식단 정보가 없습니다.";
    mealList.append(li);
    return;
  }

  items.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    mealList.append(li);
  });

  renderAllergyInfo(menuText);
}

function parseMealXml(xmlText) {
  const parser = new DOMParser();
  const xml = parser.parseFromString(xmlText, "application/xml");

  const errorNode = xml.querySelector("parsererror");
  if (errorNode) {
    throw new Error("XML 형식 파싱에 실패했습니다.");
  }

  const code = xml.querySelector("RESULT > CODE")?.textContent?.trim();
  const message = xml.querySelector("RESULT > MESSAGE")?.textContent?.trim() || "";
  const row = xml.querySelector("row");

  // 조회 성공 + row 있음
  if (code === "INFO-000" && row) {
    return {
      found: true,
      mealName: row.querySelector("MMEAL_SC_NM")?.textContent?.trim() || "급식",
      menu: row.querySelector("DDISH_NM")?.textContent?.trim() || "",
    };
  }

  // 조회 성공이지만 데이터 없음
  if (code && code !== "INFO-000") {
    return {
      found: false,
      message: message || "해당 날짜 급식 정보가 없습니다.",
    };
  }

  // code가 없고 row도 없는 케이스
  if (!row) {
    return { found: false, message: "해당 날짜 급식 정보가 없습니다." };
  }

  return {
    found: true,
    mealName: row.querySelector("MMEAL_SC_NM")?.textContent?.trim() || "급식",
    menu: row.querySelector("DDISH_NM")?.textContent?.trim() || "",
  };
}

async function requestMealXml(targetYmd) {
  const url = new URL(API_URL);
  url.searchParams.set("ATPT_OFCDC_SC_CODE", OFFICE_CODE);
  url.searchParams.set("SD_SCHUL_CODE", SCHOOL_CODE);
  url.searchParams.set("MLSV_YMD", targetYmd);

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error("급식 정보를 불러오지 못했습니다.");
  }

  return response.text();
}

async function fetchMealInfo(dateValue) {
  const { yymmdd, yyyymmdd } = toApiDate(dateValue);

  // 제공된 URL 형식(YYMMDD) 우선 조회
  const first = parseMealXml(await requestMealXml(yymmdd));
  if (first.found) {
    return first;
  }

  // 데이터 없으면 YYYYMMDD 형식도 재시도 (환경별 차이 대응)
  const second = parseMealXml(await requestMealXml(yyyymmdd));
  return second;
}

async function loadMeal() {
  const dateValue = mealDateInput.value;
  if (!dateValue) {
    setStatus("조회할 날짜를 먼저 선택해 주세요.", "warning");
    clearMeals();
    return;
  }

  resultTitle.textContent = `${dateValue} 급식정보`;
  setStatus("급식 정보를 조회 중입니다...");
  clearMeals();

  try {
    const meal = await fetchMealInfo(dateValue);

    if (!meal.found) {
      setStatus(meal.message || "해당 날짜에 등록된 급식 정보가 없습니다.", "warning");
      return;
    }

    renderMeals(meal.menu || "");
    setStatus(`${meal.mealName} 정보입니다.`, "success");
  } catch (error) {
    const message =
      error instanceof TypeError
        ? "네트워크 요청에 실패했습니다. 로컬 파일이 아니라 웹 서버 환경에서 실행해 보세요."
        : error.message;
    setStatus(`조회에 실패했습니다. (${message})`, "warning");
  }
}

mealDateInput.value = getTodayString();
loadBtn.addEventListener("click", loadMeal);

loadMeal();
