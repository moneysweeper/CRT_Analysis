# CRT_Analysis
CRT (Candle Range Theory) 분석 웹페이지

Render Static Site에서 feature/crt-dashboard 브랜치를 선택하고 Publish Directory를 . 으로 설정합니다. 별도 빌드와 API 키가 필요 없습니다.

index.html은 Binance 현물 USDT 5종의 캔들과 전일 종가 대비 등락률(한국 시간 09시 기준)을 브라우저에서 10초 간격으로 조회합니다. 거래소 접근 제한, 네트워크 상태, 기기 시계에 따라 표시가 지연될 수 있습니다. 15분봉 연결 실패 시 snapshot.js의 과거 마감봉을 표시합니다. 다른 시간봉은 연결을 재시도합니다.

직전 봉 고가 또는 저가 돌파 후 범위 복귀를 스윕으로 분류합니다. 양쪽을 넘으면 양방향으로 구분합니다. 기존 영상 계산기는 calculator.html에 있습니다.
