# CRT_Analysis
CRT (Candle Range Theory) 분석 웹페이지

Render Static Site에서 feature/crt-dashboard 브랜치를 선택하고 Publish Directory를 . 으로 설정합니다. 별도 빌드와 API 키가 필요 없습니다.

index.html은 Binance 현물 USDT 5종의 캔들과 전일 종가 대비 등락률(한국 시간 09시 기준)을 브라우저에서 10초 간격으로 조회합니다. 거래소 접근 제한, 네트워크 상태, 기기 시계에 따라 표시가 지연될 수 있습니다. 15분봉 연결 실패 시 snapshot.js의 과거 마감봉을 표시합니다. 다른 시간봉은 연결을 재시도합니다.

직전 봉 고가 또는 저가 돌파 후 범위 복귀를 스윕으로 분류합니다. 양쪽을 넘으면 양방향으로 구분합니다. 기존 영상 계산기는 calculator.html에 있습니다.

오더블록 계산은 moneysweeper/turtlesoup (32e5ea3)의 구현을 사용합니다. order-block.js는 Flux Charts의 Volumized Order Blocks를 기반으로 하며 MPL 2.0이 적용됩니다. 체크 시 각 시간봉의 최근 300개 봉 중 마감봉으로 계산합니다. 메인 차트 아래에는 가격 범위와 체결량 비율이 표시됩니다.

기존 Render Web Service도 계속 사용할 수 있습니다. 시작 명령은 `node server.js`이며 정적 파일과 /health만 제공합니다.
