http:
  routers:
    uor-connect-app-acme:
      entryPoints: [web]
      rule: "Host(`app.uorconnect.space`) && PathPrefix(`/.well-known/acme-challenge/`)"
      priority: 100
      service: uor-connect-app-web
    uor-connect-app-redirect:
      entryPoints: [web]
      rule: "Host(`app.uorconnect.space`)"
      middlewares: [uor-connect-app-https]
      service: uor-connect-app-web
    uor-connect-app-public:
      entryPoints: [websecure]
      rule: "Host(`app.uorconnect.space`)"
      service: uor-connect-app-web
      tls: {}
  middlewares:
    uor-connect-app-https:
      redirectScheme:
        scheme: https
        permanent: true
  services:
    uor-connect-app-web:
      loadBalancer:
        servers:
          - url: http://uor-connect-app-web:80
tls:
  certificates:
    - certFile: @T@/fullchain.pem
      keyFile: @T@/privkey.pem
