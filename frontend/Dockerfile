FROM nginx:alpine

# The nginx.conf and html files are mounted via volume in docker-compose.yml for hot-reloading during development.
# In a real production build, we would COPY them.
# COPY ./nginx.conf /etc/nginx/conf.d/default.conf
# COPY ./src /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
