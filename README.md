# CRT_Analysis
CRT (Candle Range Theory) 분석 웹페이지

Render Static Site에서 feature/crt-dashboard 브랜치를 선택하고 Publish Directory를 . 으로 설정합니다. 별도 빌드와 API 키가 필요 없습니다.

index.html은 Binance 현물 USDT 5종의 캔들과 전일 종가 대비 등락률(한국 시간 09시 기준)을 브라우저에서 10초 간격으로 조회합니다. 거래소 접근 제한, 네트워크 상태, 기기 시계에 따라 표시가 지연될 수 있습니다. 15분봉 연결 실패 시 snapshot.js의 과거 마감봉을 표시합니다. 다른 시간봉은 연결을 재시도합니다.

직전 봉 고가 또는 저가 돌파 후 범위 복귀를 스윕으로 분류합니다. 양쪽을 넘으면 양방향으로 구분합니다. 기존 영상 계산기는 calculator.html에 있습니다.

오더블록 계산은 moneysweeper/turtlesoup (32e5ea3)의 구현을 사용합니다. order-block.js는 Flux Charts의 Volumized Order Blocks를 기반으로 하며 MPL 2.0이 적용됩니다. 체크 시 각 시간봉의 최근 300개 봉 중 마감봉으로 계산합니다. 메인 차트 아래에는 가격 범위와 체결량 비율이 표시됩니다.

## ICT 5단계 텔레그램 알림

알림 사용 시 Render에서 **Web Service**로 배포합니다. 기존 Static Site에서는 차트만 동작합니다.

1. GitHub 저장소의 `feature/crt-dashboard` 브랜치와 Node 런타임을 선택합니다.
2. Build Command는 `node --check server.js`, Start Command는 `node server.js`로 설정합니다. Node 22 이상을 권장합니다.
3. Render Environment에 `TELEGRAM_BOT_TOKEN`과 `TELEGRAM_CHAT_ID`를 비밀값으로 등록합니다. 토큰을 저장소나 브라우저 코드에 넣지 마세요. 봇과 대화를 시작하거나 대상 그룹에 봇을 추가하고 발송 권한을 부여합니다.
4. 서버 로그에서 `Binance close monitoring enabled`를 확인합니다. 24시간 감시에는 절전이 없는 단일 서버 인스턴스가 필요합니다. render.yaml의 기본 무료 플랜은 절전 중 신호를 놓칠 수 있습니다.

서버가 BTC, ETH, SOL, ADA, NEAR의 Binance 현물 USDT 봉 마감을 감시합니다. 차트 체크박스는 화면 표시만 제어합니다. 브라우저를 열어 둘 필요가 없습니다.

- ICT는 30분·1시간·4시간봉의 5단계 FVG 확정 시에만 발송합니다.
- 오더블록은 1시간·4시간·일봉에서 새 영역이 확정될 때 발송합니다. 병합과 무효화는 제외합니다.

마감 5초 후부터 10초 간격으로 실행 여부를 확인하고, 실패한 작업은 마감 후 10분 이내에 재시도합니다. 정상 처리한 종목·시간봉·지표는 같은 마감 시각에 다시 보내지 않습니다. 기록은 메모리에 있어 서버 재시작, 다중 인스턴스 또는 발송 응답 유실 시 중복될 수 있습니다.
