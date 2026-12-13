const path = require('path');
const { isInsideDirectory, posixPathToLocalPath } = require('../util');

class DownloadObjectCommand {
    constructor(properties = {}) {
        this.bucket = properties.bucket;
        this.key = properties.key;
        this.path = properties.path;
        this.size = properties.size;
    }

    static from(bucketObject, rootDir) {
        const relativePath = posixPathToLocalPath(bucketObject.id);
        const filePath = path.join(rootDir, relativePath);
        // Object keys can contain '..' segments: never write outside of rootDir.
        if (!isInsideDirectory(filePath, rootDir)) {
            const key = JSON.stringify(bucketObject.key);
            throw new Error(`Object key ${key} does not resolve to a path inside local directory ${JSON.stringify(rootDir)}`);
        }
        return new this({
            bucket: bucketObject.bucket,
            key: bucketObject.key,
            size: bucketObject.size,
            path: filePath,
        });
    }
}

module.exports = DownloadObjectCommand;
