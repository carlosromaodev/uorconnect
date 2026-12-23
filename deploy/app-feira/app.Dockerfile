FROM uor-connect/frontend:git-dd8728572152a805316ca72ebd763dc91c220b81
RUN rm -rf /usr/share/nginx/html/*
COPY . /usr/share/nginx/html/
RUN rm -f /usr/share/nginx/html/Dockerfile
