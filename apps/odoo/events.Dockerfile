ARG ODOO_IMAGE=odoo:20.0
FROM ${ODOO_IMAGE}
COPY requirements.txt /opt/events/requirements.txt
USER root
RUN python3 -m pip install --no-cache-dir --only-binary=:all: --target /opt/sdk -r /opt/events/requirements.txt
USER odoo
ENV PYTHONPATH=/opt/waveacross/python:/opt/sdk
COPY worker.py /opt/events/
ENTRYPOINT ["python3", "-B", "-u", "/opt/events/worker.py"]
