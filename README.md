# 지능정보사회와 정보활용 문제은행

기말고사 대비 문제를 장별로 풀 수 있는 웹 문제은행이에요. 문제는 Firebase Firestore(무료 Spark 요금제)에 장별로 묶어서 저장돼 있어요.

## 구조

```
chapters/ch1                  장 정보 (제목, 출제 포인트, 문제 수, 묶음 목록)
chapters/ch1/packs/p01        문제 묶음 (최대 250문제)
users/{uid}/progress/ch1      로그인한 사람의 풀이 기록 (장마다 문서 1개)
```

- 장 하나를 열 때 읽는 문서 수는 그 장의 묶음 수와 같아요. 10,000문제 전체를 읽어도 50건 안팎이에요.
- 문제 묶음 배열(`questions`)은 색인에서 빼 두었어요 (`firestore.indexes.json`).

## 파일

| 파일 | 역할 |
|---|---|
| `index.html`, `style.css`, `js/app.js` | 문제 풀이 화면 |
| `js/db.js` | Firestore·로그인 함수 |
| `js/firebase-config.js` | Firebase 웹 앱 설정값 |
| `admin.html` | 관리자용 문제 올리기 화면 |
| `tools/questions-source.js` | 문제 원본 |
| `tools/split-chapters.js` | 원본을 장별 묶음 JSON(`data/`)으로 나누기 |
| `firestore.rules` | 보안 규칙 (문제는 누구나 읽기, 관리자만 쓰기) |

## 문제를 늘리거나 고칠 때

1. `tools/questions-source.js`의 `Q` 배열에 같은 형식으로 문제를 추가해요.
2. `node tools/split-chapters.js`를 실행하면 `data/`가 새로 만들어져요.
3. 커밋하고 푸시한 뒤, 사이트의 `admin.html`에서 관리자 계정으로 로그인하고 **문제 올리기**를 눌러요.
